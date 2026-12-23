const ENTITY_ADMIN_DATA_ACTIONS = new Set([
  "form.create",
  "form.create_from_template",
  "form.update",
  "form.visibility.changed",
  "form.publish",
  "form.duplicate",
  "form.delete",
  "form.logo.update",
  "form.logo.delete",
  "user.create",
  "user.update",
  "user.delete",
  "access_url.create",
  "access_url.toggle",
  "access_url.regenerate",
]);

export function shouldNotifyEntityAdminAction(actorRole, action) {
  return actorRole === "entity_admin" && ENTITY_ADMIN_DATA_ACTIONS.has(action);
}
