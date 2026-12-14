// Styles depend on the object, not on a demo page or an ancestor's theme.
// Leave illustration, video and animated letter pixels to their own renderer.
const groups = {
  dialogue:
    'ai-agent-lanes ai-attachment ai-autocomplete ai-branches ai-checkout ai-citations ai-code-run ai-connect ai-context-meter ai-diff-review ai-handoff ai-inline-edit ai-input-search ai-loading ai-memory ai-message-queue ai-model-selector ai-order-status ai-prompt ai-redact ai-schedule ai-send ai-text-loading ai-token-alternatives ai-tool-approval ai-tool-calls ai-voice',
  command:
    'attract-button bell-button cart-button command-button gradient-button hold-button particle-button save-button slide-text-button slide-to-confirm switch-button tear-button undo-button v0-button',
  entry:
    'action-search-bar amount-pad avatar-picker card-field currency-transfer detent-dial file-upload liquid-slider location-picker pull-cord seat-map signature-pad slot-picker stay-picker timezone-planner tip-selector wheel-picker',
  leaf: 'apple-activity-card bento-grid boarding-pass card-flip card-stack metric-card page-flip receipt-printer spending-ring stack-panel uptime-card',
  media:
    'activity-terrain carousel-cards clip-trimmer contact-sheet focal-point-picker lightbox-grid liquid-glass-card photo-straighten synced-transcript',
  index: 'marking-menu morphic-navbar profile-dropdown scroll-index smooth-tab team-selector toolbar',
  status:
    'empty-state helpful-rating inline-alert liquid-gauge loader morph-popover notification-stack promise-toast save-status smooth-drawer status-island',
};
const material = new Map(
  Object.entries(groups).flatMap(([role, names]) => names.split(' ').map((name) => [name, role] as const)),
);
export const materialOf = (name: string) => material.get(name) ?? 'art';
