# Is a multi-agent coding pipeline better than a single agent? One measured comparison

Not automatically. On the same small task, a single coding agent finished in 4 minutes 16 seconds with 23 passing tests, while an 11-stage multi-agent pipeline took about 27 minutes and 24 model calls for the same 23 passing tests. In a blind review the single agent's code drew no high-severity objection; the pipeline's code drew two, both caused by a requirement dropped at the planning stage.

## The setup

The task was a Python package, refund_guard, that decides whether to refund a cancelled order. The same order may be refunded only once, payment calls can time out, retries need idempotency keys, and unknown outcomes must be marked for reconciliation. Both runs used the same acceptance command: uv run --no-project --with pytest python -m pytest -q.

The pipeline was Agora, an open-source harness that runs PM, Planning, UX, SA, Architect, SD, DBA, Dev, QA, DevOps and a final review, with GPT writing and Claude reviewing the core documents and the code. The single agent was one Claude Opus session given the same requirement.

## The numbers

Pipeline: about 27 minutes, 24 model calls, 549 lines of code and docs, 23 tests passed, blind review 2 high, 6 medium, 1 low. Single agent: 4 minutes 16 seconds, one session with 23 tool turns, 1,255 lines, 23 tests passed, blind review 0 high, 7 medium, 2 low. Both code bases were anonymized and reviewed by a fresh Claude Opus session with the same rubric, where a high objection had to quote the code.

## Why the pipeline lost points

Both high objections said the package never retries after a timeout, while the requirement asked for timeout retries. The cause sits in the planning stage: the model recommended "conservative pending reconciliation, no automatic retry" and the automated driver accepted the recommendation. Planning was not cross-reviewed, so every later role built on that decision. This is the hand-off problem in miniature: each stage did its job against the documents it received, and nobody checked them against the original requirement again.

## What the pipeline still did well

Cross-model review caught real defects during design, such as a guard UPDATE that omitted the order id and an error path that could print an untrusted provider reference to the terminal. Those are the kind of bugs a second family of models finds and the author misses. The useful part of multi-agent work was the independent reviewer, not the number of roles.

## Limits

This is one task and one run per arm. The single agent used Claude Opus because the GPT quota was exhausted, so model family and workflow are mixed. The blind reviewer was also Opus. The pipeline's decisions were answered automatically with the recommended option, which a human engineer might not have done.

## What changes next

A recommended option that drops or weakens any line of the original requirement must say so and be presented as a trade-off, not as the default. The planning recommendation gets checked against the requirement items. The comparison will be re-run with the same model on both sides. The raw notes are in lesson 0030 of the Agora repository.
