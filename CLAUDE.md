# Squad role matching: agent notes

- Build on a feature branch and open a PR into `main`.
- Squad's tables in the `public` schema are read-only source data. Derived tables (interactions, embeddings, weights) go in the `matching` schema, each created by a re-runnable SQL file in `db/`. `npm run setup` runs those files.
- Matching logic lives in `src/matching/` as plain TypeScript with no Next.js imports, so the eval script and the UI run the same code.
- Every ranking change is checked against the offline eval (`npm run eval`) before it is claimed as better.
- Each design decision gets a record in `docs/decisions/` (context, options, choice, why).
- `data/` holds the Squad dump, which is real people's data. It never goes to git.
