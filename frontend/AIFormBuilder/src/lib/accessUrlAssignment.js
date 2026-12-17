/** Users linked to a URL; several form creators may share one URL. */
export function getAssignedUsers(option) {
  return Array.isArray(option?.assignedUsers) ? option.assignedUsers.filter(Boolean) : [];
}

export function isAccessUrlAssigned(option) {
  return getAssignedUsers(option).length > 0;
}

export function sharedCount(option) {
  return getAssignedUsers(option).length;
}
