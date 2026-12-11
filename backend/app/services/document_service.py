from __future__ import annotations

import csv
import io
import json
import re
import zipfile
from typing import List, Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models import UploadedFile, UsageLog
from app.services.openrouter_service import openrouter_service


def extract_document_text(ext: str, raw: bytes) -> tuple[str, dict]:
    """Extract readable text and metadata from supported documents, spreadsheets, code, and ZIPs."""
    meta: dict = {"ext": ext}

    if ext in {".txt", ".md"} or ext in {
        ".py", ".js", ".ts", ".tsx", ".jsx", ".java", ".c", ".cpp", ".h", ".hpp",
        ".go", ".rs", ".rb", ".php", ".html", ".css", ".scss", ".sql", ".json",
        ".yaml", ".yml", ".toml", ".sh", ".xml",
    }:
        text = raw.decode("utf-8", errors="replace").replace("\x00", "")
        return text[:120000], meta

    if ext == ".csv":
        decoded = raw.decode("utf-8", errors="replace")
        reader = list(csv.reader(io.StringIO(decoded)))
        meta["rows"] = len(reader)
        meta["columns"] = len(reader[0]) if reader else 0
        preview_lines = [", ".join(row) for row in reader[:200]]
        return "\n".join(preview_lines)[:120000], meta

    if ext == ".pdf":
        try:
            import fitz  # PyMuPDF

            doc = fitz.open(stream=raw, filetype="pdf")
            pages = [page.get_text("text") for page in doc]
            meta["pages"] = len(doc)
            return "\n\n".join(pages)[:120000], meta
        except ImportError:
            return "[PDF uploaded. Install PyMuPDF (pymupdf) for full PDF text extraction.]", meta
        except Exception as exc:
            return f"[Could not parse PDF: {exc}]", meta

    if ext == ".docx":
        try:
            import docx

            doc = docx.Document(io.BytesIO(raw))
            paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
            meta["paragraphs"] = len(paragraphs)
            return "\n".join(paragraphs)[:120000], meta
        except ImportError:
            return "[DOCX uploaded. Install python-docx for full Word text extraction.]", meta
        except Exception as exc:
            return f"[Could not parse DOCX: {exc}]", meta

    if ext == ".xlsx":
        try:
            import pandas as pd

            xl = pd.ExcelFile(io.BytesIO(raw))
            meta["sheets"] = xl.sheet_names
            parts = []
            for sheet in xl.sheet_names[:5]:
                df = xl.parse(sheet).head(100)
                parts.append(f"### Sheet: {sheet}\n{df.to_csv(index=False)}")
            return "\n\n".join(parts)[:120000], meta
        except ImportError:
            return "[XLSX uploaded. Install pandas & openpyxl for Excel parsing.]", meta
        except Exception as exc:
            return f"[Could not parse XLSX: {exc}]", meta

    if ext == ".zip":
        try:
            with zipfile.ZipFile(io.BytesIO(raw)) as zf:
                names = zf.namelist()[:100]
                meta["file_count"] = len(zf.namelist())
                parts = [f"Archive contents ({len(zf.namelist())} files):"]
                for name in names[:25]:
                    if name.endswith("/"):
                        continue
                    try:
                        data = zf.read(name)
                        if len(data) < 40000 and b"\x00" not in data:
                            snippet = data.decode("utf-8", errors="replace")[:4000]
                            parts.append(f"\n--- {name} ---\n{snippet}")
                        else:
                            parts.append(f"\n--- {name} ({len(data)} bytes) ---")
                    except Exception:
                        parts.append(f"\n--- {name} ---")
                return "\n".join(parts)[:120000], meta
        except Exception as exc:
            return f"[Could not inspect ZIP archive: {exc}]", meta

    return "", meta


def _chunk_text(text: str, chunk_size: int = 1600, overlap: int = 200) -> List[str]:
    if not text:
        return []
    chunks: List[str] = []
    start = 0
    while start < len(text):
        end = start + chunk_size
        chunks.append(text[start:end])
        if end >= len(text):
            break
        start = max(0, end - overlap)
    return chunks


def _score_chunk(query_terms: set[str], chunk: str) -> int:
    lower = chunk.lower()
    return sum(lower.count(term) for term in query_terms)


async def ask_documents_for_user(
    db: Session,
    user_id: str,
    question: str,
    document_ids: Optional[List[str]] = None,
    model: Optional[str] = None,
) -> dict:
    query = db.query(UploadedFile).filter(UploadedFile.user_id == user_id)
    if document_ids:
        query = query.filter(UploadedFile.id.in_(document_ids))
    else:
        query = query.filter(
            UploadedFile.media_type.in_(["document", "spreadsheet", "code", "archive"])
        )

    docs = query.order_by(UploadedFile.created_at.desc()).limit(10).all()
    if not docs:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No uploaded documents found for this query.",
        )

    terms = {t.lower() for t in re.findall(r"[A-Za-z0-9_]{2,}", question)}
    scored_chunks: List[tuple[int, str, str]] = []
    for doc in docs:
        for chunk in _chunk_text(doc.extracted_text):
            score = _score_chunk(terms, chunk) if terms else 1
            scored_chunks.append((score, doc.original_filename, chunk))

    scored_chunks.sort(key=lambda x: x[0], reverse=True)
    top_chunks = scored_chunks[:6]
    if not top_chunks:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No extractable text found in the selected documents.",
        )

    context_block = "\n\n".join(
        f"[Source: {fname}]\n{chunk}" for _, fname, chunk in top_chunks
    )

    messages = [
        {
            "role": "system",
            "content": (
                "You are AtriloraGPT Document Intelligence. Answer the user's question "
                "using the provided document excerpts. Cite the source filename when referencing facts. "
                "If the answer is not in the excerpts, state that clearly."
            ),
        },
        {
            "role": "user",
            "content": f"Document Excerpts:\n{context_block}\n\nQuestion: {question}",
        },
    ]

    answer, used_model, usage = await openrouter_service.chat_completion(
        messages=messages,
        model=model or "openrouter/free",
        temperature=0.2,
        max_tokens=2048,
    )

    db.add(
        UsageLog(
            user_id=user_id,
            endpoint="/api/studio/documents/ask",
            model=used_model,
            prompt_tokens=usage.get("prompt_tokens", 0),
            completion_tokens=usage.get("completion_tokens", 0),
            total_tokens=usage.get("total_tokens", 0),
        )
    )
    db.commit()

    return {
        "answer": answer,
        "model": used_model,
        "sources": list({fname for _, fname, _ in top_chunks}),
        "usage": usage,
    }
