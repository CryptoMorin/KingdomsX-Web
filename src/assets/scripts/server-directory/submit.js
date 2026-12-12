import { dismissSiteToast, showSiteToast } from "../site-toast.js";
import {
  appendPublicFields,
  createListingDescriptionField,
  createListingMetadataFields,
  createListingNameField,
  listingDescriptionIssue,
  listingDetailsPayload
} from "./listing-detail-fields.js";
import { createSubmitFormKit } from "./submit-forms.js";
import { VERIFICATION_POLL_DELAYS, createVerificationController } from "./submit-verification.js";
import {
  SERVER_MESSAGES,
  createNotificationArea,
  notificationFromItem,
  renderOwnedStateView
} from "./submit-views.js";

const initServerSubmit = () => {
  const root = document.querySelector("[data-server-submit-dashboard]");

  if (!(root instanceof HTMLElement)) {
    return;
  }

  const apiBase = root.dataset.serverApiBase || window.location.origin;
  const turnstileSiteKey = root.dataset.turnstileSiteKey || "";
  const isLocalBuild = root.dataset.localBuild === "true";
  const serversUrl = root.dataset.serversUrl || "/servers";
  const discordUrl = root.dataset.discordUrl;
  const submitSection = root.closest(".servers-submit");
  let currentState = null;

  const apiUrl = (path) => new URL(path, apiBase);
  const currentReturnPath = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("auth");

    return `${url.pathname}${url.search}`;
  };

  const ensureToastContainer = () => {
    let container = document.querySelector("[data-server-submit-toast-container]");

    if (container instanceof HTMLElement) {
      return container;
    }

    container = document.createElement("div");
    container.className =
      "toast-container position-fixed bottom-0 end-0 p-3 site-toast-container d-flex flex-column align-items-end";
    container.dataset.serverSubmitToastContainer = "";
    document.body.append(container);

    return container;
  };

  const showToast = (options) => showSiteToast({ container: ensureToastContainer(), ...options });

  const setSubmitView = (view) => {
    submitSection?.classList.toggle("is-logged-out", view === "logged-out");
  };

  const verificationTimers = { poll: 0, countdown: 0, expiry: 0 };
  let load = async () => {};
  let replaceRoot = () => {};

  const forms = createSubmitFormKit({
    root,
    page: { apiUrl, currentReturnPath, serversUrl, discordUrl, turnstileSiteKey },
    messages: SERVER_MESSAGES,
    render: {
      setSubmitView,
      replaceRoot: (...nodes) => replaceRoot(...nodes),
      reload: () => load()
    }
  });

  const {
    disposeControls,
    statePanel,
    renderSubmitLoading,
    renderLoggedOut,
    createAccountBar,
    comparableValue,
    publicSnapshot,
    publicFormSnapshot,
    identitySnapshot,
    isValidPublicServerAddress,
    createAddressPortGroup,
    createSubmitSection,
    createSubmitNotice,
    submissionPayload,
    renderTurnstile,
    renderTurnstileField,
    submitButtonLabel
  } = forms;

  replaceRoot = (...nodes) => {
    disposeControls();
    window.clearTimeout(verificationTimers.poll);
    window.clearTimeout(verificationTimers.expiry);
    window.clearInterval(verificationTimers.countdown);
    root.removeAttribute("aria-busy");
    root.replaceChildren(...nodes);
  };

  const renderOwnedState = (item) => {
    renderOwnedStateView({
      item,
      user: currentState.user,
      forms,
      page: { apiUrl, serversUrl, setSubmitView, replaceRoot },
      actions: { renderForm, load }
    });
  };

  const createIdentityChangedNotice = () => {
    const column = document.createElement("div");
    column.className = "col-12";

    const notice = document.createElement("div");
    notice.className = "server-submit-notice is-error d-flex align-items-center gap-3 p-3 rounded-3";

    const icon = document.createElement("i");
    icon.className =
      "fa-solid fa-exclamation site-feedback-icon d-inline-flex align-items-center justify-content-center flex-shrink-0";
    icon.setAttribute("aria-hidden", "true");

    const content = document.createElement("div");
    content.className = "d-grid gap-1 min-w-0";

    const title = document.createElement("strong");
    title.textContent = SERVER_MESSAGES.submit.verificationExpired.title;

    const message = document.createElement("p");
    message.className = "mb-0";
    message.textContent = SERVER_MESSAGES.submit.verificationExpired.message;

    content.append(title, message);
    notice.append(icon, content);
    column.append(notice);

    return column;
  };

  const createVerificationComplete = () => {
    const column = document.createElement("div");
    column.className = "col-12";

    const notice = document.createElement("div");
    notice.className = "server-submit-notice is-success d-flex align-items-center gap-3 p-3 rounded-3";

    const icon = document.createElement("i");
    icon.className =
      "fa-solid fa-check site-feedback-icon d-inline-flex align-items-center justify-content-center flex-shrink-0";
    icon.setAttribute("aria-hidden", "true");

    const content = document.createElement("div");
    content.className = "d-grid gap-1 min-w-0";

    const title = document.createElement("strong");
    title.textContent = SERVER_MESSAGES.submit.verificationComplete.title;

    const message = document.createElement("p");
    message.className = "mb-0";
    message.textContent = SERVER_MESSAGES.submit.verificationComplete.message;

    content.append(title, message);
    notice.append(icon, content);
    column.append(notice);

    return column;
  };

  const renderForm = (mode, item = null) => {
    setSubmitView("authenticated");
    const restoringListing = mode === "restore";
    const needsStaffReview = mode === "new" || mode === "resubmit";

    const panel = document.createElement("div");
    panel.className = "server-submit-form-shell d-flex flex-column gap-4";

    if (currentState?.user) {
      panel.append(createAccountBar(currentState.user));
    }

    if (item?.rejectionReason || restoringListing) {
      panel.append(createNotificationArea([notificationFromItem(item)], createSubmitNotice));
    }

    const form = document.createElement("form");
    form.className = "server-submit-form d-flex flex-column gap-4";
    form.noValidate = false;
    const baselineIdentity = item && !restoringListing ? identitySnapshot(item) : null;
    const baselinePublic = item && !restoringListing ? publicSnapshot(item) : null;

    if (!restoringListing) {
      const identity = createSubmitSection(
        "Server Information",
        createListingNameField(item),
        createAddressPortGroup(item),
        createListingDescriptionField(item),
        ...createListingMetadataFields(item)
      );

      const publicFields = document.createElement("div");
      publicFields.className = "row g-3";
      appendPublicFields(publicFields, item);

      const publicSection = document.createElement("section");
      publicSection.className = "server-submit-section surface-lift d-flex flex-column gap-3 p-3 p-md-4 rounded-3";

      const publicTitle = document.createElement("h2");
      publicTitle.className = "server-submit-section-title mb-0";
      publicTitle.textContent = "Website & Socials";

      publicSection.append(publicTitle, publicFields);
      form.append(identity, publicSection);
    }

    const currentIdentitySnapshot = () => {
      const formData = new FormData(form);

      return {
        name: comparableValue(formData.get("name")),
        address: comparableValue(formData.get("address")).toLowerCase(),
        port: comparableValue(formData.get("port") || "25565") || "25565"
      };
    };

    const currentVerificationTarget = () => {
      if (restoringListing) {
        return { address: item.host, port: String(item.port) };
      }

      const formData = new FormData(form);

      return {
        address: comparableValue(formData.get("address")).toLowerCase(),
        port: comparableValue(formData.get("port") || "25565") || "25565"
      };
    };

    const currentPublicSnapshot = () => publicFormSnapshot(form);

    const review = createSubmitSection("Server Verification");
    const reviewRow = review.querySelector(".row");
    const reviewHeading = review.querySelector(".server-submit-section-title");
    const reviewHeader = document.createElement("div");
    reviewHeader.className = "d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3";

    const reviewIntro = document.createElement("div");
    reviewIntro.className = "d-grid gap-1 min-w-0";

    const reviewHelp = document.createElement("p");
    reviewHelp.className = "server-submit-proof-help mb-0";
    reviewHelp.textContent = SERVER_MESSAGES.submit.verification.help;

    const reviewAction = document.createElement("div");
    reviewAction.className = "d-flex flex-shrink-0";

    if (reviewHeading instanceof HTMLElement) {
      reviewHeading.replaceWith(reviewHeader);
      reviewIntro.append(reviewHeading, reviewHelp);
      reviewHeader.append(reviewIntro, reviewAction);
    }

    const canKeepPreviousVerification =
      (mode === "edit" && item?.reviewStatus === "approved") ||
      (mode === "resubmit" && item?.reviewStatus === "rejected" && item?.reverificationRequired === false);
    const submitHooks = { updateSubmitState: () => {} };

    const verification = createVerificationController({
      form,
      reviewRow,
      reviewAction,
      state: {
        canKeepPreviousVerification,
        currentState,
        timers: verificationTimers,
        restoreListingVersion: restoringListing ? `${item.id}:${item.updatedAt}` : null
      },
      page: { apiUrl, messages: SERVER_MESSAGES, showToast },
      render: {
        isValidPublicServerAddress,
        createIdentityChangedNotice,
        createVerificationComplete,
        currentVerificationTarget,
        onStateChange: () => submitHooks.updateSubmitState()
      }
    });

    verification.restoreActiveVerification();

    const actions = document.createElement("div");
    actions.className =
      "server-submit-actions d-flex flex-column flex-sm-row align-items-center justify-content-center gap-3";

    const submit = document.createElement("button");
    submit.className =
      "btn btn-site btn-site-primary d-inline-flex align-items-center justify-content-center gap-2 fw-bold";
    submit.type = "submit";
    submit.innerHTML = `<i class="fa-solid fa-paper-plane" aria-hidden="true"></i> ${submitButtonLabel(mode)}`;

    const view = document.createElement("a");
    view.className = "btn btn-site d-inline-flex align-items-center justify-content-center gap-2 fw-bold";
    view.href = serversUrl;
    view.innerHTML = '<i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to Servers';

    if (item) {
      const cancel = document.createElement("button");
      cancel.className = "btn btn-site d-inline-flex align-items-center justify-content-center gap-2 fw-bold";
      cancel.type = "button";
      cancel.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i> Cancel';
      cancel.addEventListener("click", () => renderOwnedState(item));
      actions.append(submit, cancel);
    } else {
      actions.append(submit, view);
    }

    form.append(review, renderTurnstileField(), actions);
    panel.append(form);
    replaceRoot(panel);

    if (turnstileSiteKey) {
      renderTurnstile(form);
    }

    verification.renderVerification(verification.verificationRequired);

    const hasObjectChanges = (current, baseline) =>
      Boolean(baseline) && Object.keys(current).some((key) => current[key] !== baseline[key]);

    const formHasChanges = () => {
      const verificationChanged = verification.verificationRequired && verification.verificationIsComplete();

      return (
        hasObjectChanges(currentIdentitySnapshot(), baselineIdentity) ||
        hasObjectChanges(currentPublicSnapshot(), baselinePublic) ||
        verificationChanged
      );
    };

    const hasResubmitChanges = () => mode !== "resubmit" || formHasChanges();
    let submitting = false;

    submitHooks.updateSubmitState = () => {
      const blockedByProtection = !turnstileSiteKey && !isLocalBuild;
      const blockedByUnchangedResubmit = mode === "resubmit" && !hasResubmitChanges();
      const blockedByVerification = verification.verificationRequired && !verification.verificationIsComplete();

      submit.disabled = submitting || blockedByProtection || blockedByVerification;
      submit.title = blockedByUnchangedResubmit
        ? SERVER_MESSAGES.submit.unchangedResubmit
        : blockedByVerification
          ? SERVER_MESSAGES.submit.verification.requiredMessage
          : "";
    };

    const updateProofRequirement = () => {
      if (verification.activeVerification && !verification.verificationIdentityMatches()) {
        verification.clearStoredVerification();
        verification.resetIdentityMismatch();
        verification.renderVerification(verification.verificationRequired);
      }

      if (!baselineIdentity || !canKeepPreviousVerification) {
        submitHooks.updateSubmitState();

        return;
      }

      const currentIdentity = currentIdentitySnapshot();
      const requiresVerification =
        currentIdentity.address !== baselineIdentity.address || currentIdentity.port !== baselineIdentity.port;

      if (requiresVerification !== verification.verificationRequired) {
        verification.verificationRequired = requiresVerification;
        verification.renderVerification(requiresVerification);
      } else if (requiresVerification) {
        verification.renderVerification(requiresVerification);
      }

      submit.innerHTML = `<i class="fa-solid fa-paper-plane" aria-hidden="true"></i> ${submitButtonLabel(mode)}`;
      submitHooks.updateSubmitState();
    };

    ["address", "port"].forEach((fieldName) => {
      const control = form.elements.namedItem(fieldName);

      if (control instanceof HTMLElement) {
        control.addEventListener("input", updateProofRequirement);
      }
    });
    updateProofRequirement();
    form.addEventListener("input", () => submitHooks.updateSubmitState());
    form.addEventListener("change", () => submitHooks.updateSubmitState());
    submitHooks.updateSubmitState();

    if (verification.activeVerification?.status === "pending") {
      const createdAt = new Date(verification.activeVerification.createdAt).getTime();
      const fallbackFirstCheckAt = Number.isFinite(createdAt)
        ? createdAt + VERIFICATION_POLL_DELAYS[0]
        : Date.now() + VERIFICATION_POLL_DELAYS[0];
      const scheduledAt = verification.nextPollAt || fallbackFirstCheckAt;

      verification.scheduleVerificationPoll(Math.max(0, scheduledAt - Date.now()));
      verification.renderVerification(verification.verificationRequired);
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      if (submitting) {
        return;
      }

      const description = form.elements.namedItem("description");
      const descriptionIssue =
        description instanceof HTMLTextAreaElement
          ? listingDescriptionIssue(description.value, SERVER_MESSAGES.submit.verification.requirements)
          : "";

      if (descriptionIssue) {
        showToast({
          title: SERVER_MESSAGES.submit.verification.incompleteTitle,
          message: descriptionIssue,
          kind: "is-warning",
          delay: 6500
        });
        description.focus();

        return;
      }

      if (!form.reportValidity()) {
        return;
      }

      if (mode === "resubmit" && !hasResubmitChanges()) {
        showToast({
          title: SERVER_MESSAGES.submit.toasts.noChangesMade.title,
          message: SERVER_MESSAGES.submit.toasts.noChangesMade.message,
          kind: "is-warning"
        });
        submitHooks.updateSubmitState();

        return;
      }

      if (mode === "edit" && !formHasChanges()) {
        showToast({
          title: SERVER_MESSAGES.submit.toasts.noChangesToSave.title,
          message: SERVER_MESSAGES.submit.toasts.noChangesToSave.message,
          kind: "is-success"
        });
        renderOwnedState(item);

        return;
      }

      const requiresVerification = verification.verificationRequired;

      if (requiresVerification && !verification.verificationIsComplete()) {
        showToast({
          title: SERVER_MESSAGES.submit.verification.pendingTitle,
          message: SERVER_MESSAGES.submit.verification.requiredMessage,
          kind: "is-warning"
        });
        submitHooks.updateSubmitState();

        return;
      }

      const verificationChallengeId = verification.activeVerification?.id ?? "";
      const postSubmission = restoringListing || needsStaffReview || requiresVerification;
      const payload = restoringListing
        ? { verificationChallengeId, turnstileToken: String(new FormData(form).get("cf-turnstile-response") ?? "") }
        : postSubmission ? submissionPayload(form, verificationChallengeId) : listingDetailsPayload(form);
      const { restore, toasts } = SERVER_MESSAGES.submit;
      const messages = restoringListing ? restore : {
        submitting: {
          title: needsStaffReview ? toasts.submitting.reviewTitle : toasts.submitting.saveTitle,
          message: needsStaffReview ? toasts.submitting.reviewMessage : toasts.submitting.saveMessage
        },
        success: {
          title: needsStaffReview ? toasts.success.submittedTitle : toasts.success.savedTitle,
          message: needsStaffReview ? toasts.success.submittedMessage : toasts.success.savedMessage
        },
        failure: {
          title: needsStaffReview ? toasts.failure.submissionTitle : toasts.failure.saveTitle,
          message: needsStaffReview ? toasts.failure.submissionMessage : toasts.failure.saveMessage
        }
      };

      submitting = true;
      submitHooks.updateSubmitState();
      const progressToast = showToast({
        ...messages.submitting,
        kind: "is-warning",
        autohide: false
      });

      try {
        const endpoint = restoringListing
          ? "/api/servers/me/restore"
          : mode === "new" ? "/api/servers/submit"
            : postSubmission ? "/api/servers/me/resubmit" : "/api/servers/me/details";
        const response = await fetch(apiUrl(endpoint), {
          method: postSubmission ? "POST" : "PATCH",
          credentials: "include",
          headers: {
            "content-type": "application/json",
            accept: "application/json"
          },
          body: JSON.stringify(payload)
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(data.error || messages.failure.message);
        }

        if (requiresVerification) {
          verification.clearStoredVerification();
        }

        window.turnstile?.reset?.();
        dismissSiteToast(progressToast);

        const autoSuspended = data.status === "suspended" || data.item?.reviewStatus === "suspended";
        const result = autoSuspended ? {
          title: toasts.success.suspendedTitle,
          message: toasts.success.suspendedMessage
        } : messages.success;

        showToast({
          ...result,
          kind: autoSuspended ? "is-error" : "is-success"
        });
        load();
      } catch (error) {
        window.turnstile?.reset?.();
        dismissSiteToast(progressToast);
        showToast({
          title: messages.failure.title,
          message: error instanceof Error ? error.message : messages.failure.message,
          kind: "is-error",
          delay: 6200
        });
      } finally {
        submitting = false;
        submitHooks.updateSubmitState();
      }
    });
  };

  const renderAuthenticated = (state) => {
    currentState = state;

    if (!state.item) {
      renderForm("new");

      return;
    }

    renderOwnedState(state.item);
  };

  load = async () => {
    renderSubmitLoading();

    try {
      const response = await fetch(apiUrl("/api/servers/me"), {
        credentials: "include",
        headers: { accept: "application/json" }
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || SERVER_MESSAGES.submit.loadStatusError);
      }

      if (!data.authenticated) {
        currentState = null;
        const url = new URL(window.location.href);
        const membershipRequired = url.searchParams.get("auth") === "not-member";

        renderLoggedOut(membershipRequired);

        if (membershipRequired) {
          url.searchParams.delete("auth");
          window.history.replaceState(window.history.state, "", url);
        }

        return;
      }

      renderAuthenticated(data);
    } catch (error) {
      replaceRoot(
        statePanel(
          SERVER_MESSAGES.submit.dashboardUnavailableTitle,
          error instanceof Error ? error.message : SERVER_MESSAGES.submit.dashboardUnavailableMessage,
          "fa-solid fa-exclamation",
          "servers-state-error"
        )
      );
    }
  };

  load();
};

initServerSubmit();
