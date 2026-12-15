require('dotenv').config();

const { randomBytes } = require('crypto');
const { Client } = require('pg');

const CHANNEL_COUNT = 1000;
const BATCH_SIZE = 100;
const channelCategories = [
  {
    category: 'Music',
    topics: ['acoustic covers', 'music production', 'live sessions'],
  },
  {
    category: 'Gaming',
    topics: ['indie games', 'game reviews', 'co-op playthroughs'],
  },
  {
    category: 'Education',
    topics: ['study tips', 'science explainers', 'learning strategies'],
  },
  {
    category: 'People & Blogs',
    topics: ['daily routines', 'personal stories', 'city life'],
  },
  {
    category: 'Entertainment',
    topics: ['sketch comedy', 'pop culture', 'movie reviews'],
  },
  {
    category: 'Science & Technology',
    topics: ['new gadgets', 'software tutorials', 'tech explainers'],
  },
  {
    category: 'Howto & Style',
    topics: ['DIY projects', 'style guides', 'home makeovers'],
  },
  {
    category: 'Travel & Events',
    topics: ['weekend trips', 'travel guides', 'local discoveries'],
  },
  {
    category: 'Food',
    topics: ['easy recipes', 'home cooking', 'restaurant reviews'],
  },
  {
    category: 'Sports',
    topics: ['training routines', 'match analysis', 'outdoor challenges'],
  },
];

const columns = [
  'id',
  'channel_url',
  'socialblade_category',
  'bio_email',
  'subscribers',
  'location',
  'channel_name',
  'timestamp',
  'description',
  'instagram',
  'twitter',
  'facebook',
  'tiktok',
  'pinterest',
  'others',
  'joined',
  'views',
  'created_at',
  'createdBy',
  'updated_at',
  'updatedBy',
];

function createUuid() {
  const bytes = randomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(
    12,
    16,
  )}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function createSeedChannels(faker) {
  const now = new Date();

  return Array.from({ length: CHANNEL_COUNT }, (_, index) => {
    const number = index + 1;
    const creatorName = faker.person.fullName();
    const firstName = creatorName.split(' ')[0];
    const { category, topics } = faker.helpers.arrayElement(channelCategories);
    const topic = faker.helpers.arrayElement(topics);
    const channelName = faker.helpers.arrayElement([
      creatorName,
      `${firstName} ${faker.word.adjective()} ${topic}`,
      `The ${faker.word.adjective()} ${topic} Studio`,
      `${firstName}'s ${topic} Journal`,
    ]);
    const handleBase = faker.helpers
      .slugify(channelName)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 20);
    const handle = `${handleBase || 'creator'}${number}`;
    const emailName = faker.helpers
      .slugify(creatorName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const subscribers = Math.floor(
      Math.exp(
        faker.number.float({
          min: Math.log(100),
          max: Math.log(5000000),
        }),
      ),
    );
    const country = faker.location.country();
    const joinedDate = faker.date.between({
      from: new Date('2007-05-01T00:00:00.000Z'),
      to: now,
    });
    const description = `${creatorName} shares ${topic} from ${country}. Subscribe for ${faker.word.adjective()} videos, practical tips, and new projects every week.`;

    return [
      createUuid(),
      `https://www.youtube.com/@${handle}`,
      category,
      JSON.stringify([`${emailName}@example.com`]),
      subscribers,
      country,
      channelName,
      faker.date.recent({ days: 365 }),
      description,
      `@${handle}`,
      `@${handle}_yt`,
      handle,
      `@${handle}_clips`,
      `@${handle}_pins`,
      `https://example.com/${handle}/links`,
      `${joinedDate.toLocaleString('en-US', {
        month: 'long',
        timeZone: 'UTC',
      })} ${joinedDate.getUTCFullYear()}`,
      String(Math.floor(subscribers * faker.number.float({ min: 8, max: 120 }))),
      now,
      null,
      now,
      null,
    ];
  });
}

function buildInsertQuery(rows) {
  const quotedColumns = columns
    .map(column => `"${column}"`)
    .join(', ');
  const values = [];
  const placeholders = rows.map(row => {
    const rowPlaceholders = row.map((value, index) => {
      values.push(value);
      return `$${values.length}`;
    });
    return `(${rowPlaceholders.join(', ')})`;
  });

  return {
    text: `INSERT INTO "youtube" (${quotedColumns}) VALUES ${placeholders.join(
      ', ',
    )}`,
    values,
  };
}

async function seedYoutube() {
  const requiredConfig = ['DB_HOST', 'DB_USER', 'DB_NAME'];
  const missingConfig = requiredConfig.filter(
    key => !process.env[key] || !process.env[key].trim(),
  );
  if (missingConfig.length > 0) {
    throw new Error(
      `Missing database configuration: ${missingConfig.join(', ')}.`,
    );
  }

  const port = Number(process.env.DB_PORT || 5432);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('DB_PORT must be a valid TCP port.');
  }

  const client = new Client({
    host: process.env.DB_HOST,
    port,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  await client.connect();
  try {
    const { faker } = await import('@faker-js/faker');
    await client.query('BEGIN');
    const channels = createSeedChannels(faker);

    for (let start = 0; start < channels.length; start += BATCH_SIZE) {
      const batch = channels.slice(start, start + BATCH_SIZE);
      const query = buildInsertQuery(batch);
      await client.query(query.text, query.values);
      console.log(
        `Inserted ${Math.min(start + batch.length, channels.length)} of ${
          channels.length
        } channels (pending commit).`,
      );
    }

    await client.query('COMMIT');
    console.log(`Successfully seeded ${CHANNEL_COUNT} YouTube channels.`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

module.exports = { buildInsertQuery, createSeedChannels };

if (require.main === module) {
  seedYoutube().catch(error => {
    console.error('Failed to seed YouTube channels:', error.message);
    process.exitCode = 1;
  });
}
