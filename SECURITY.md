# Security Policy

## Reporting a vulnerability

Please do **not** open a public issue for security vulnerabilities.

Report privately via GitHub Security Advisories for the affected repository, or
email the maintainers. Include reproduction steps and impact assessment.

## Scope

This control plane coordinates pins and integration gates across sibling repos.
A vulnerability in any pinned revision should be reported against that repository;
pin updates land here via `compat-spec.json`.

## Supported versions

Only the revisions recorded in `compat-spec.json` are supported.
