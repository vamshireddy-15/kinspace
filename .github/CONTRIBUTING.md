# Contributing to Kinspace

Thank you for exploring Kinspace. This repository is a student-led product under active development. Changes are reviewed against the existing product decisions, privacy rules and release gates.

## Start here

1. Read the [project overview](../README.md) and [codebase guide](../others/docs/CODEBASE_GUIDE.md).
2. Follow the [local setup](../others/docs/LOCAL_SETUP.md). Use a separate development database and synthetic data.
3. For a substantial feature, discuss scope with the maintainer before implementation. Check the [roadmap](../others/docs/TASKS.md) and [decisions](../others/docs/DECISIONS.md) first.

## Working on a change

- Keep UI components in `frontend/`, API routes in `backend/`, shared schemas and arithmetic in `others/shared/`, and migrations in `supabase/`.
- Preserve exact integer-paise calculations, row-level security and private IOU and personal-expense boundaries.
- Keep accessibility, keyboard navigation, reduced motion and both themes in mind.
- Add tests for changed behavior and update relevant documentation.
- Never commit real credentials, session tokens, database dumps or personal records.

## Before requesting review

Run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run test` and `npm run build`. Run related Playwright tests for UI changes. SQL changes require the database CI job.

Keep commits meaningful and grouped by completed improvement. Use short descriptive subjects such as `Improve workspace expense validation`. Do not create commits just to increase contribution activity.

Describe what changed, why, how you verified it, and any remaining limitations. Include privacy-safe screenshots for UI changes. A passing CI run does not automatically authorize a live deployment.
