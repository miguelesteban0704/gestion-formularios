export function createEntityUserPayload(values) {
  return {
    name: values.name,
    email: values.email,
    username: values.username || undefined,
    ...(values.accessUrlId ? { accessUrlId: values.accessUrlId } : {}),
  };
}
