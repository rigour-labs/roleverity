.DEFAULT_GOAL := help

.PHONY: help ports volumes up down restart logs ps doctor migrate model test verify evaluate image backup restore export import delete shell

help: ## Show available local-stack commands
	@awk 'BEGIN {FS = ":.*## "; printf "AI job-search local stack\n\n"} /^[a-zA-Z_-]+:.*## / {printf "  %-12s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

ports: ## Fail clearly when another local stack owns ports 1150-1154
	@sh scripts/check-ports.sh

volumes: ## Create persistent data volumes without deleting existing data
	@docker volume create ai-job-search_northstar-postgres >/dev/null
	@docker volume create northstar-ollama-data >/dev/null

up: ports volumes ## Build and start app, database, Ollama, worker, and Mailpit
	docker compose up -d --build

down: ## Stop the stack without deleting data
	docker compose down

restart: ## Recreate app services and reload environment variables
	docker compose up -d --force-recreate app worker

logs: ## Follow logs from every service
	docker compose logs -f --tail=150

ps: ## Show service and health status
	docker compose ps

doctor: ## Verify every reserved localhost endpoint
	@docker compose ps
	@test "$$(docker compose ps --status running --services | wc -l | tr -d ' ')" = "5" || (echo "Expected all 5 product services to be running" && exit 1)
	@curl --fail --silent http://127.0.0.1:1150/api/health
	@curl --fail --silent http://127.0.0.1:1152/api/v1/info >/dev/null
	@curl --fail --silent http://127.0.0.1:1154/api/tags >/dev/null
	@printf '\nApplication: http://127.0.0.1:1150\nMailpit:    http://127.0.0.1:1152\n'

migrate: ## Apply all PostgreSQL migrations
	docker compose exec app npm run migrate

model: ## Download the configured local generation and embedding models
	docker compose exec ollama ollama pull $${OLLAMA_MODEL:-qwen3:4b}
	docker compose exec ollama ollama pull all-minilm

test: ## Run unit tests inside the application image
	docker compose run --rm --no-deps verify npm run test

verify: ## Run lint, typecheck, tests, and production build in Docker
	docker compose run --rm --no-deps verify

evaluate: ## Run deterministic agent and safety evaluations
	docker compose run --rm --no-deps verify npm run evaluate

image: ## Build the production OCI image
	docker build -t ai-job-search:local .

backup: ## Create a private local database backup
	bash scripts/backup.sh

restore: ## Restore FILE; requires CONFIRM=1
	@test -n "$(FILE)" || (echo "Usage: make restore FILE=backups/file.dump CONFIRM=1" && exit 1)
	@test "$(CONFIRM)" = "1" || (echo "Set CONFIRM=1 to replace the local database" && exit 1)
	bash scripts/restore.sh "$(FILE)" --confirm-overwrite

export: ## Export EMAIL profile data to ignored local storage
	@test -n "$(EMAIL)" || (echo "Usage: make export EMAIL=you@example.com" && exit 1)
	docker compose exec app npm run data:export -- "$(EMAIL)"

import: ## Import FILE profile data
	@test -n "$(FILE)" || (echo "Usage: make import FILE=exports/file.json" && exit 1)
	docker compose exec app npm run data:import -- "$(FILE)"

delete: ## Delete EMAIL data; requires CONFIRM=1
	@test -n "$(EMAIL)" || (echo "Usage: make delete EMAIL=user@example.com CONFIRM=1" && exit 1)
	@test "$(CONFIRM)" = "1" || (echo "Set CONFIRM=1 to delete account data" && exit 1)
	docker compose exec app npm run data:delete -- "$(EMAIL)" "--confirm=$(EMAIL)"

shell: ## Open a shell in the app container
	docker compose exec app sh
