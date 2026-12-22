import { prisma } from '@hookrelay/db';

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

afterEach(async () => {
  await prisma.attempt.deleteMany();
  await prisma.event.deleteMany();
  await prisma.endpoint.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
});