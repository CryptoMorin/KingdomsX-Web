import { formatDate } from "../site-date.js";
import {
  appendServerLink,
  createOwnerStat,
  createReviewDateStat,
  createReviewStatus,
  createServerCardShell,
  createServerMetadataStats,
  createServerStat,
  createServerStatus,
  playerCountLabel,
  SERVER_DESCRIPTION_LIMIT,
  versionLabel
} from "./ui.js";

export const SERVER_MESSAGES = {
  submit: {
    membershipRequired: {
      title: "Discord membership required",
      message:
        "You need to be a member of our Discord server to be able to log in and submit your server. Join using the same Discord account, then return here and try signing in again."
    },
    loggedOutSteps: [
      {
        icon: "fa-brands fa-discord",
        title: "Sign in with Discord",
        text: "Log in with your Discord account so you can manage your submission later."
      },
      {
        icon: "fa-solid fa-list-check",
        title: "Add server details",
        text: "Enter the public address, description, website, and social links you want shown on your listing."
      },
      {
        icon: "fa-solid fa-stamp",
        title: "Wait for review",
        text: "Staff checks the listing before it appears. If it is rejected, you can update it and resubmit."
      }
    ],
    protectionMissing:
      "Submission protection is not configured for this build. Set PUBLIC_TURNSTILE_SITE_KEY before enabling production submissions.",
    verification: {
      help: "Confirm that your server is running KingdomsX.",
      generate: "Start Verification",
      generating: "Starting Verification",
      pendingTitle: "Waiting for your server",
      pendingMessage:
        "Run the command below in-game or from your server console. This page will update automatically once your server responds and verification is complete.",
      verifiedTitle: "Server verified",
      verifiedMessage:
        "Your server responded successfully, confirming that you are running KingdomsX. You can now submit your listing for review.",
      verifiedUpdateMessage:
        "Your server responded successfully, confirming that you are running KingdomsX. You can now save your changes.",
      verifiedRestoreMessage: "Your server is still using KingdomsX. You can now restore your listing.",
      expiredTitle: "Verification failed",
      expiredMessage:
        "Your server did not respond before the verification code expired, so we couldn't confirm that you are running KingdomsX. Start verification again to try once more.",
      unavailableTitle: "Couldn't start verification",
      unavailableMessage: "Verification could not be started.",
      staleMessage: "This verification session is no longer available. Start verification again.",
      incompleteTitle: "Complete your server details",
      copy: "Copy Command",
      copied: "Copied!",
      copiedTitle: "Command copied",
      copiedMessage: "Paste the command into your Minecraft server to continue verification.",
      copyFailureTitle: "Couldn't copy command",
      copyFailureMessage: "Unable to copy the command.",
      nextCheck: "Next check",
      requiredMessage: "Complete the plugin verification before submitting.",
      requirements: {
        name: "Enter a server name with at least 3 characters.",
        address: "Enter a valid public Minecraft server address.",
        port: "The port must be between 1 and 65535.",
        descriptionMinimum: (length) => `Write at least 40 characters in the description (${length}/40).`,
        descriptionMaximum: `Keep the description within ${SERVER_DESCRIPTION_LIMIT} characters.`
      }
    },
    verificationExpired: {
      title: "Verification expired",
      message:
        "Since you changed the server address or port, you need to verify your server again to confirm it's still running KingdomsX."
    },
    verificationComplete: {
      title: "Verification complete",
      message: "Your previous verification is still valid. Your server is confirmed to be running KingdomsX."
    },
    unchangedResubmit:
      "Please correct the issues mentioned in the staff review feedback before resubmitting for new review.",
    status: {
      pending: "Your server is waiting for staff review.",
      approved: "Your server is approved and visible on the public server list.",
      rejected: "This listing needs changes before staff can approve it.",
      suspended: "This listing is suspended. Contact staff if you believe it should be reviewed again.",
      hidden_offline:
        "We hid your listing after 14 days of server downtime. Re-verify that your server is still using KingdomsX to restore it at the same address. If the address changed, update your details and resubmit for review.",
      fallback: "This listing is tied to your Discord account."
    },
    notifications: {
      approvedTitle: "Listing approved",
      pendingTitle: "Review pending",
      hiddenOfflineTitle: "Your listing is hidden",
      feedbackTitle: "Review feedback"
    },
    restore: {
      submitting: { title: "Restoring listing", message: "Checking that your server is back online..." },
      success: { title: "Listing restored", message: "Your server is back on the public server list." },
      failure: { title: "Couldn’t restore listing", message: "Try restoring your listing again in a bit." }
    },
    toasts: {
      noChangesMade: {
        title: "No changes made",
        message:
          "Please correct the issues mentioned in the staff review feedback before resubmitting for a new review."
      },
      noChangesToSave: {
        title: "No changes to save",
        message: "Your server details are already up to date."
      },
      submitting: {
        reviewTitle: "Submitting for review",
        saveTitle: "Saving changes",
        reviewMessage: "Sending your server listing to staff review...",
        saveMessage: "Saving your public server details..."
      },
      success: {
        suspendedTitle: "Submission suspended",
        submittedTitle: "Submitted for review",
        savedTitle: "Changes saved",
        suspendedMessage: "This server address is suspended and cannot be sent to staff for review.",
        submittedMessage: "Staff will review your submission before it appears on the public server list.",
        savedMessage: "Your public server details were saved."
      },
      failure: {
        submissionTitle: "Submission failed",
        saveTitle: "Save failed",
        submissionMessage: "Submission failed.",
        saveMessage: "Unable to save changes.",
        deleteTitle: "Delete failed",
        deleteMessage: "Unable to delete submission."
      }
    },
    disabledReasons: {
      suspended: "Suspended submissions cannot be edited or resubmitted.",
      pending: "Server details can't be edited while your submission is under staff review."
    },
    deleteConfirm: "Are you sure you want to delete your server submission? This cannot be undone.",
    dashboardUnavailableTitle: "Submission dashboard is unavailable",
    dashboardUnavailableMessage: "Please try again soon.",
    loadStatusError: "Unable to check submission status."
  }
};

export const statusMessage = (item) =>
  SERVER_MESSAGES.submit.status[item.reviewStatus] || SERVER_MESSAGES.submit.status.fallback;

export const notificationFromItem = (item) => ({
  kind: item.reviewStatus === "approved" ? "is-success" : item.reviewStatus === "pending" ? "is-warning" : "is-error",
  icon:
    item.reviewStatus === "approved"
      ? "fa-solid fa-check"
      : item.reviewStatus === "pending"
        ? "fa-solid fa-clock"
        : "fa-solid fa-exclamation",
  title:
    item.reviewStatus === "approved"
      ? SERVER_MESSAGES.submit.notifications.approvedTitle
      : item.reviewStatus === "pending"
        ? SERVER_MESSAGES.submit.notifications.pendingTitle
        : item.reviewStatus === "hidden_offline"
          ? SERVER_MESSAGES.submit.notifications.hiddenOfflineTitle
          : SERVER_MESSAGES.submit.notifications.feedbackTitle,
  message: item.reviewStatus === "hidden_offline" ? statusMessage(item) : item.rejectionReason || statusMessage(item)
});

export const checkHealthNoticeFromItem = (item) => {
  const health = item?.checkHealth;

  if (item?.reviewStatus !== "approved" || !health) {
    return null;
  }

  const autoHideDays = Number(health.autoHideAfterDays ?? 14);

  if (health.state === "offline") {
    const daysUntil = health.daysUntilAutoHide;

    if (daysUntil === 0) {
      return {
        kind: "is-error",
        icon: "fa-solid fa-exclamation",
        title: "Your listing is about to be hidden",
        message: `Your server has been offline for ${autoHideDays} days. Bring it back online to keep your listing visible.`
      };
    }

    const sinceMessage = health.offlineSince
      ? `Your server has been offline since ${formatDate(health.offlineSince)}. `
      : "";
    const offlineCondition = sinceMessage ? "If it stays offline" : "If your server stays offline";
    const cutoffText = typeof daysUntil === "number"
      ? `${offlineCondition}, we’ll hide your listing in ${daysUntil} ${daysUntil === 1 ? "day" : "days"}${health.autoHideAt ? `, around ${formatDate(health.autoHideAt)}` : ""}.`
      : `If your server stays offline for ${autoHideDays} days, we’ll hide your listing.`;

    return {
      kind: typeof daysUntil === "number" && daysUntil <= 3 ? "is-error" : "is-warning",
      icon: "fa-solid fa-exclamation",
      title: "Your server is offline",
      message: `${sinceMessage}${cutoffText}`
    };
  }

  if (health.state === "degraded" && !item.status?.online && !item.status?.checkedAt) {
    return {
      kind: "is-warning",
      icon: "fa-solid fa-exclamation",
      title: "We couldn’t confirm your server’s status",
      message: "We haven’t been able to confirm that your server is online. Check that players can connect using the address on your listing."
    };
  }

  return null;
};

export const createNotificationArea = (items, createSubmitNotice) => {
  const area = document.createElement("div");
  area.className = "server-submit-notifications d-flex flex-column gap-3";

  area.append(...items.filter(Boolean).map(createSubmitNotice));

  return area;
};

export const createServerSummary = (item, actions = null) => {
  const chips = document.createElement("div");
  chips.className = "server-card-tags d-flex flex-wrap align-items-start justify-content-end gap-2 flex-shrink-0";
  chips.append(createServerStatus(item.status, { shrink: true }), createReviewStatus(item));

  const stats = document.createElement("div");
  stats.className = "server-stats row row-cols-1 row-cols-sm-2 g-2";
  stats.append(
    createOwnerStat(item.owner, "col-12 w-100"),
    ...createServerMetadataStats(item),
    createServerStat("Players", playerCountLabel(item.status), "fa-solid fa-user-group"),
    createServerStat("Version", versionLabel(item.status), "fa-solid fa-code-branch"),
    createServerStat("Submitted", formatDate(item.submission?.createdAt ?? item.createdAt), "fa-solid fa-clock"),
    createReviewDateStat(item)
  );

  const links = document.createElement("div");
  links.className = "server-links d-flex flex-wrap gap-2";
  appendServerLink(links, item.websiteUrl, "Website", "website");
  (item.socialLinks ?? []).forEach((link) => {
    appendServerLink(links, link.url, link.host ? `${link.label}: ${link.host}` : link.label, link.key, link.label);
  });

  const footer = document.createElement("div");
  footer.className =
    "server-card-bottom d-flex flex-wrap align-items-stretch align-items-md-center justify-content-start justify-content-md-between gap-2 mt-auto min-w-0";

  const hasLinks = links.childElementCount > 0;

  if (hasLinks) {
    footer.append(links);
  }

  if (actions instanceof HTMLElement && actions.childElementCount > 0) {
    footer.append(actions);
  }

  if (!hasLinks) {
    footer.classList.remove("justify-content-start", "justify-content-md-between");
    footer.classList.add("justify-content-end");
  }

  return createServerCardShell({
    server: item,
    headingTag: "h2",
    cardClassName:
      "server-card surface-panel surface-lift server-submit-summary d-flex flex-column gap-3 w-100 p-3 overflow-hidden rounded-3",
    chips,
    description: item.description,
    descriptionClassName: "server-description mb-0",
    afterDescription: [stats],
    footer: footer.childElementCount > 0 ? footer : null
  });
};

export const renderOwnedStateView = ({ item, user, forms, page, actions }) => {
  page.setSubmitView("authenticated");

  const panel = document.createElement("div");
  panel.className = "server-submit-owned d-flex flex-column gap-4 min-w-0";
  panel.append(forms.createAccountBar(user));

  panel.append(createNotificationArea([notificationFromItem(item), checkHealthNoticeFromItem(item)], forms.createSubmitNotice));

  let summary = null;
  const cardActions = document.createElement("div");
  cardActions.className = "server-card-actions d-flex flex-wrap gap-2 ms-md-auto";

  if (item.canEditPublicDetails) {
    const edit = document.createElement("button");
    edit.className =
      "btn btn-site btn-site-primary btn-site-sm d-inline-flex align-items-center justify-content-center gap-2 fw-bold";
    edit.type = "button";
    edit.innerHTML = '<i class="fa-solid fa-pen-to-square" aria-hidden="true"></i> Edit Server Details';
    edit.addEventListener("click", () => actions.renderForm("edit", item));
    cardActions.append(edit);
  } else if (item.canRequestReview) {
    const hidden = item.reviewStatus === "hidden_offline";

    if (hidden) {
      const restore = document.createElement("button");
      restore.className =
        "btn btn-site btn-site-primary btn-site-sm d-inline-flex align-items-center gap-2 justify-content-center fw-bold";
      restore.type = "button";
      restore.innerHTML = '<i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Restore Listing';
      restore.addEventListener("click", () => actions.renderForm("restore", item));
      cardActions.append(restore);
    }

    const edit = document.createElement("button");
    const variant = hidden ? "btn-site-secondary" : "btn-site btn-site-primary";
    edit.className = `btn ${variant} btn-site-sm d-inline-flex align-items-center justify-content-center gap-2 fw-bold`;
    edit.type = "button";
    edit.innerHTML = '<i class="fa-solid fa-pen-to-square" aria-hidden="true"></i> Update Details and Resubmit';
    edit.addEventListener("click", () => actions.renderForm("resubmit", item));
    cardActions.append(edit);
  } else if (item.reviewStatus === "suspended") {
    const tooltipWrap = document.createElement("span");
    tooltipWrap.className = "server-submit-disabled-action d-inline-flex";
    tooltipWrap.tabIndex = 0;
    tooltipWrap.dataset.bsToggle = "tooltip";
    tooltipWrap.dataset.bsPlacement = "top";
    tooltipWrap.dataset.bsTitle = SERVER_MESSAGES.submit.disabledReasons.suspended;

    const edit = document.createElement("button");
    edit.className =
      "btn btn-site btn-site-primary btn-site-sm d-inline-flex align-items-center justify-content-center gap-2 fw-bold";
    edit.type = "button";
    edit.disabled = true;
    edit.innerHTML = '<i class="fa-solid fa-lock" aria-hidden="true"></i> Update Details and Resubmit';
    tooltipWrap.append(edit);
    cardActions.append(tooltipWrap);
  } else if (item.reviewStatus === "pending") {
    const tooltipWrap = document.createElement("span");
    tooltipWrap.className = "server-submit-disabled-action d-inline-flex";
    tooltipWrap.tabIndex = 0;
    tooltipWrap.dataset.bsToggle = "tooltip";
    tooltipWrap.dataset.bsPlacement = "top";
    tooltipWrap.dataset.bsTitle = SERVER_MESSAGES.submit.disabledReasons.pending;

    const edit = document.createElement("button");
    edit.className =
      "btn btn-site btn-site-primary btn-site-sm d-inline-flex align-items-center justify-content-center gap-2 fw-bold";
    edit.type = "button";
    edit.disabled = true;
    edit.innerHTML = '<i class="fa-solid fa-pen-to-square" aria-hidden="true"></i> Edit Server Details';
    tooltipWrap.append(edit);
    cardActions.append(tooltipWrap);
  }

  const deleteButton = document.createElement("button");
  deleteButton.className =
    "btn btn-site btn-site-sm action-danger d-inline-flex align-items-center justify-content-center gap-2 fw-bold";
  deleteButton.type = "button";
  deleteButton.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> Delete Submission';
  deleteButton.addEventListener("click", async () => {
    if (!window.confirm(SERVER_MESSAGES.submit.deleteConfirm)) {
      return;
    }

    deleteButton.disabled = true;

    try {
      const response = await fetch(page.apiUrl("/api/servers/me"), {
        method: "DELETE",
        credentials: "include",
        headers: { accept: "application/json" }
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || SERVER_MESSAGES.submit.toasts.failure.deleteMessage);
      }

      actions.load();
    } catch (error) {
      panel.insertBefore(
        createNotificationArea(
          [
            {
              kind: "is-error",
              icon: "fa-solid fa-exclamation",
              title: SERVER_MESSAGES.submit.toasts.failure.deleteTitle,
              message: error instanceof Error ? error.message : SERVER_MESSAGES.submit.toasts.failure.deleteMessage
            }
          ],
          forms.createSubmitNotice
        ),
        summary
      );
      deleteButton.disabled = false;
    }
  });
  cardActions.append(deleteButton);

  summary = createServerSummary(item, cardActions);
  panel.append(summary);

  const view = document.createElement("a");
  view.className = "btn btn-site d-inline-flex align-items-center justify-content-center gap-2 fw-bold";
  view.href = page.serversUrl;
  view.innerHTML = '<i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to Servers';

  const actionRow = document.createElement("div");
  actionRow.className = "server-submit-actions d-flex flex-column flex-sm-row justify-content-center gap-3";
  actionRow.append(view);
  panel.append(actionRow);
  page.replaceRoot(panel);
  forms.initTooltips(panel);
};
