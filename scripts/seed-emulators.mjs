const url =
  'http://127.0.0.1:8080/v1/projects/family-tree-demo/databases/(default)/documents/invites/admin%40example.com';

const response = await fetch(url, {
  method: 'PATCH',
  headers: {
    Authorization: 'Bearer owner',
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    fields: {
      admin: { booleanValue: true },
    },
  }),
});

if (!response.ok) {
  throw new Error(`Failed to seed emulator invite: ${response.status} ${await response.text()}`);
}

console.log('Seeded admin@example.com with admin access.');
