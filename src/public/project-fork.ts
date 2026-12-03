import { AuthService, requestMessage } from "./shared/auth";
import { showManagementDialog } from "./shared/management-dialog";
import { workspaceActions } from "./shared/workspace-access";

type Workspace = {
	id: string;
	name: string;
	role: string;
};

const auth = new AuthService();
let forkRequest: AbortController | undefined;

export const showProjectFork = (project: {
	id: string;
	title: string;
}): void => {
	const dialog = document.querySelector<HTMLDialogElement>(
		"#fork-project-dialog",
	);
	const form = dialog?.querySelector<HTMLFormElement>("#fork-project-form");
	const title = dialog?.querySelector("#fork-project-title");
	const destination =
		dialog?.querySelector<HTMLSelectElement>("#fork-workspace");
	const cancel = dialog?.querySelector<HTMLButtonElement>(
		"#fork-project-cancel",
	);
	const submit = dialog?.querySelector<HTMLButtonElement>(
		"#fork-project-submit",
	);
	const status = dialog?.querySelector("#fork-project-status");
	const error = dialog?.querySelector("#fork-project-error");
	if (
		!dialog ||
		dialog.open ||
		!form ||
		!title ||
		!destination ||
		!cancel ||
		!submit ||
		!status ||
		!error
	)
		return;

	forkRequest?.abort();
	const request = new AbortController();
	const { signal } = request;
	forkRequest = request;
	let submitting = false;

	const refreshSubmit = (): void => {
		submit.disabled = submitting || destination.disabled || !destination.value;
	};

	const loadDestinations = async (): Promise<void> => {
		try {
			const response = await auth.fetchAuthenticated("/workspaces", { signal });
			const { workspaces } = (await response.json()) as {
				workspaces: Workspace[];
			};
			if (signal.aborted) return;

			for (const workspace of workspaces) {
				if (!workspaceActions(workspace.role).createProject) continue;
				destination.add(new Option(workspace.name, workspace.id));
			}
			const available = destination.options.length > 1;
			status.textContent = available
				? ""
				: "No eligible destination workspaces.";
			destination.disabled = !available;
			refreshSubmit();
			if (available) destination.focus();
		} catch (cause) {
			if (signal.aborted) return;
			status.textContent = "";
			error.textContent = requestMessage(
				"Unable to load destination workspaces.",
				cause,
			);
		}
	};

	const submitFork = async (event: SubmitEvent): Promise<void> => {
		event.preventDefault();
		if (submit.disabled) return;
		const workspaceId = destination.value;
		submitting = true;
		destination.disabled = true;
		cancel.disabled = true;
		status.textContent = "Creating fork…";
		error.textContent = "";
		refreshSubmit();
		let created: { id: string; workspace_id: string };
		try {
			const response = await auth.fetchAuthenticated(
				`/projects/${encodeURIComponent(project.id)}/fork`,
				{
					method: "POST",
					body: JSON.stringify({ workspaceId }),
					signal,
				},
			);
			const result = (await response.json()) as { project: typeof created };
			created = result.project;
		} catch (cause) {
			if (signal.aborted) return;
			status.textContent = "";
			error.textContent = requestMessage("Unable to fork the project.", cause);
			submitting = false;
			destination.disabled = false;
			cancel.disabled = false;
			refreshSubmit();
			destination.focus();
			return;
		}

		if (signal.aborted) return;
		const editorUrl = new URL("./editor.html", window.location.href);
		editorUrl.searchParams.set("projectId", created.id);
		try {
			localStorage.setItem("currentWorkspaceId", created.workspace_id);
		} catch {
			status.textContent =
				"Fork created. Unable to save the dashboard workspace selection.";
		}
		window.location.assign(editorUrl);
	};

	form.addEventListener("submit", (event) => void submitFork(event), {
		signal,
	});
	destination.addEventListener("change", refreshSubmit, { signal });
	cancel.addEventListener(
		"click",
		() => {
			if (!submitting) dialog.close();
		},
		{ signal },
	);
	dialog.addEventListener(
		"cancel",
		(event) => {
			if (submitting) event.preventDefault();
		},
		{ signal },
	);
	dialog.addEventListener(
		"close",
		() => {
			if (dialog.open) return;
			request.abort();
			forkRequest = undefined;
		},
		{ signal },
	);

	title.textContent = `Fork ${project.title}`;
	destination.replaceChildren(new Option("Choose a destination", ""));
	destination.disabled = true;
	cancel.disabled = false;
	status.textContent = "Loading workspaces…";
	error.textContent = "";
	refreshSubmit();
	showManagementDialog(dialog);
	void loadDestinations();
};
