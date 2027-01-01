# Security policy

Kinspace is an early-access application. Shared financial records and private one-to-one obligations must stay within their intended access boundaries.

## Reporting a security issue

Please contact the repository owner privately through an established contact channel, or use GitHub's private vulnerability reporting if it is enabled for the repository. Do not post security vulnerabilities in public issues.

Include the affected feature, reproduction steps using synthetic data, expected and observed behavior, and impact. Do not include real access tokens, passwords, user identifiers or financial records. Do not test by accessing someone else's account or data.

## Security design

- User-scoped API access and PostgreSQL row-level security.
- Narrow database functions for sensitive mutations.
- Private workspaces, private IOUs and owner-only personal travel data.
- No service-role credentials in the application or browser.
- Authenticated API responses and private financial data excluded from offline caching.

Read the [security design and threat model](../others/docs/SECURITY.md) and the [deployment guide](../others/docs/DEPLOYMENT.md) for architecture and operational details.
