"""O3: time one summary rewording with the LLM the demo would use, on the demo laptop.

    HADAQ_LLM=ollama:qwen2.5:7b python tools/time_llm.py        # a local model (ollama pull qwen2.5:7b first)
    HADAQ_LLM=anthropic:claude-sonnet-5-5 python tools/time_llm.py

The chain sends text only, never photos, and keeps the template when the model changes a number or a zone. The plan's
rule: over about 10 s, use Claude for the prototype and say on the slide that production runs an in-Kingdom model
(DGDA Q10: data stays in the Kingdom). Prints the time, whether the rewording was kept, and the Arabic summary.
"""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

from hadaq_agents import chain
from hadaq_schemas import CaptureResults, ProcessRequest

EXAMPLES = Path(__file__).resolve().parents[1] / "contracts" / "v2" / "examples"


def main() -> int:
    model = os.getenv("HADAQ_LLM", "mock")
    request = ProcessRequest.model_validate(json.loads((EXAMPLES / "process_request.json").read_text(encoding="utf-8")))
    findings = CaptureResults.model_validate(json.loads((EXAMPLES / "capture_results.json").read_text(encoding="utf-8"))).findings
    for f in findings:
        f.lookalike = f.priority = f.change = None
    base = chain.run_chain(request.capture_id, findings, request.wall, [], detector="example", llm="mock")
    template_ar, template_en = chain.template_summary(base.findings, base.work_orders, [], request.wall)
    start = time.perf_counter()
    summary_ar, _, mode = chain.reword(template_ar, template_en, model)
    seconds = time.perf_counter() - start
    print(f"model {model}: {seconds:.1f} s, summary: {mode}")
    print(summary_ar)
    if model != "mock":
        verdict = "fast enough for the live demo" if seconds <= 10 else "over 10 s: use Claude for the prototype, say production runs an in-Kingdom model"
        print(verdict)
    return 0


if __name__ == "__main__":
    sys.exit(main())
