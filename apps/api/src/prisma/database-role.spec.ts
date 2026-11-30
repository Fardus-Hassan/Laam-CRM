import { databaseIsWritable } from './database-role';

describe('databaseIsWritable', () => {
  it('follows the database role when the check exists', async () => {
    await expect(databaseIsWritable({ isWritable: async () => false })).resolves.toBe(false);
    await expect(databaseIsWritable({ isWritable: async () => true })).resolves.toBe(true);
  });

  it('treats a test double without the check as the writer', async () => {
    await expect(databaseIsWritable({})).resolves.toBe(true);
  });
});
