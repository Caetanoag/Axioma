<div align="center">

# Axioma

**Your LaTeX projects. Your infrastructure.**

An open-source, self-hosted LaTeX editor for academic writing, research and document management.

[![Release](https://img.shields.io/github/v/release/Caetanoag/Axioma)](https://github.com/Caetanoag/Axioma/releases)
[![License](https://img.shields.io/badge/license-AGPL--3.0-blue)](#license)
[![Docker](https://img.shields.io/badge/deployment-Docker-2496ED)](#getting-started)

[Features](#features) · [Screenshots](#screenshots) · [Getting started](#getting-started) · [Development](#development)

<img src="assets/editor.png" alt="Axioma LaTeX editor with compiled PDF" width="100%">

</div>

## Overview

Axioma provides a browser-based environment for writing, organizing and compiling LaTeX documents on your own server. It is designed for students, researchers and academic teams who want to manage their documents without relying on a hosted editing service.

Install Axioma once on a server and access it from a browser. LaTeX compilation takes place on the server, so users do not need a local TeX installation.

## Features

| Feature            | Description                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| LaTeX editor       | Syntax highlighting, command completion, snippets and multi-file projects.                        |
| PDF preview        | Compile documents, inspect error logs and retain the last successful PDF while correcting errors. |
| Project management | Organize documents into workspaces, assign tags, archive, restore and fork projects.              |
| Sharing            | Grant reader, commenter or editor access, optionally with an expiration date.                     |
| Discussions        | Comment on projects, files or individual lines and resolve discussions.                           |
| Version history    | Save file versions with optional notes and restore earlier content.                               |
| Account management | Manage profiles, active sessions and workspace invitations.                                       |
| Self-hosting       | Deploy with Docker Compose and keep project data in your own PostgreSQL instance.                 |

Real-time simultaneous editing is not included in v1.0.0.

## Screenshots

### Organize your work

<p align="center">
	<img src="assets/dashboard.png" alt="Project dashboard" width="100%">
</p>

Manage projects, workspaces, tags and shared documents from a single dashboard.

### Light and dark themes

<p align="center">
	<img src="assets/editor-dark.png" alt="Dark editor" width="49%">
	<img src="assets/dashboard-dark.png" alt="Dark dashboard" width="49%">
</p>

### Accounts and workspaces

<p align="center">
	<img src="assets/login-screen.png" alt="Login screen" width="49%">
	<img src="assets/profile.png" alt="Account profile and sessions" width="49%">
</p>

Screenshots use fictional data from a disposable installation.

## Getting started

The published release supports Linux amd64 and requires Docker Engine and Docker Compose. The application image includes the LaTeX compilation environment.

1. Download the [compose.yaml for v1.0.0](https://github.com/Caetanoag/Axioma/releases/download/v1.0.0/compose.yaml) into a new directory.
2. Open a terminal in that directory and run:

```sh
docker compose up -d
```

3. Open `http://127.0.0.1:3000` on the host and register an account.
4. Create a workspace and a project, open `main.tex` and select **Compile PDF**.

The default configuration binds to localhost. For access from another device, configure `AXIOMA_BIND_ADDR` with the server's IP address or `0.0.0.0`. Use appropriate network access controls and HTTPS when exposing the service remotely.

The Compose setup generates database credentials and persists them alongside the database in named volumes. Preserve both `postgres_data` and `credentials` when recreating containers.

To stop the application without deleting its volumes:

```sh
docker compose down
```

## Architecture

```mermaid
flowchart TD
    A[Web browser] --> B[Axioma server]
    B --> C[(PostgreSQL)]
    B --> D[latexmk / TeX Live]
    D --> B
```

| Layer             | Technology                                    |
| ----------------- | --------------------------------------------- |
| Frontend          | HTML, CSS, TypeScript — no frontend framework |
| Backend           | Bun, TypeScript, Express 5, Zod               |
| Database          | PostgreSQL                                    |
| LaTeX compilation | latexmk, TeX Live                             |
| Deployment        | Docker, Docker Compose                        |

## Development

Clone the repository and start a local build:

```sh
git clone https://github.com/Caetanoag/Axioma.git
cd Axioma
docker compose -f docker-compose.yaml up -d --build
```

The development instance is available at `http://localhost:3000` by default.

For detailed deployment, configuration, API and development instructions, see the [technical reference](docs/REFERENCE.md).

## License

Axioma is distributed under the GNU Affero General Public License v3.0 only (AGPL-3.0-only).
