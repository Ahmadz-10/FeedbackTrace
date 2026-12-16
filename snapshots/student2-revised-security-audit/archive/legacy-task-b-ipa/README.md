# Legacy Task B — IPA prototype

This is a preserved implementation snapshot of the former Service Quality Decision Intelligence module. Its scope is now superseded by the two-stage feedback QA workload.

The code is intentionally outside the active TypeScript source tree and is not loaded by NestJS, Next.js or the shared contracts package.

The previous module performed a basic deterministic Importance–Performance Analysis calculation and validation of approved findings. University-document processing, RAG and recommendation generation were not complete in the Node.js baseline. The old dashboard also contained illustrative service-priority, document and recommendation previews.

Retain this code for historical comparison only. New features must be implemented in the Student 1 or Student 2 branch according to the new proposal.
