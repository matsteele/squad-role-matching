# Squad role matching: agent notes

- Personal repo (github.com/matsteele). Nothing from Cultivo's codebase is copied in: patterns may be reused, code may not.
- `main` holds the scaffold. Build on a feature branch and open a PR into `main`; the PR is a deliverable Squad reviews.
- The database is Squad's sample dump, restored locally as `squad`. Treat it as read-only source data. Derived tables (embeddings, features) go in their own schema `matching`, created by a script in `scripts/`, so the dump can be re-restored without losing work.
- Matching logic lives in `src/matching/` as plain TypeScript with no Next.js imports, so the eval script and the UI run the same code.
- Every ranking change is checked against the offline eval (`npm run eval`) before it is claimed as better.
- Each design decision gets a record in `docs/decisions/` (context, options, choice, why). These feed the final presentation.
- `.planning/` and `data/` never go to git.
