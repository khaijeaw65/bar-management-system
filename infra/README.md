# infra/

All infrastructure files live here. Application code never does.

| Path | What | When |
|---|---|---|
| `infra/docker-compose.yml` | Local dev: Postgres 16 + Redis | Created by the first brief that needs a local DB (`BE-000` or later) |
| `infra/docker/` | Production images: `api.Dockerfile` (NestJS; also runs migrations via command override) and `web.Dockerfile` (Next.js standalone, needs `--build-arg NEXT_PUBLIC_API_URL`). Build from repo root: `docker build -f infra/docker/<api|web>.Dockerfile -t bar-<api|web> .` | BRIEF-078 (BRIEF-079 pushes them to ECR) |
| `infra/terraform/` | dev stack (DR-037); see its README | BRIEF-079 (network, data, ECR, ECS cluster) · BRIEF-080 (ALB, ACM, Route 53, services) |

Rules:
- Protected: agents edit files here only when a `Ready` brief lists the exact path as unlocked.
- Never commit Terraform state, `.tfvars` with secrets, or `.terraform/` (see `infra/terraform/.gitignore`).
- Decision: `docs/decisions/DR-001-iac-terraform.md`.

Run local dev from repo root:
```bash
docker compose -f infra/docker-compose.yml up -d
```
