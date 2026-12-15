require('dotenv').config();

const readline = require('readline');
const { Client } = require('pg');

const confirmationText = 'DROP ALL TABLES';

function askForConfirmation() {
  const interface = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise(resolve => {
    interface.question(
      `This will permanently remove application tables, migration history, and enum types from the public schema while preserving platform tables. Type "${confirmationText}" to continue: `,
      answer => {
        interface.close();
        resolve(answer === confirmationText);
      },
    );
  });
}

async function dropAllTables() {
  if (!(await askForConfirmation())) {
    console.log('Database reset cancelled.');
    return;
  }

  const client = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  try {
    await client.connect();
    await client.query(`
      DROP TABLE IF EXISTS
        "public"."user_youtube",
        "public"."user_linkedin",
        "public"."payment",
        "public"."request",
        "public"."review",
        "public"."user",
        "public"."profile",
        "public"."youtube",
        "public"."linkedin",
        "public"."google",
        "public"."migrations"
    `);
    await client.query(`
      DROP TYPE IF EXISTS "public"."request_status_enum";
      DROP TYPE IF EXISTS "public"."user_accessrole_enum";
    `);
    console.log(
      'Application tables, migration history, and enum types were dropped; other public-schema objects were preserved.',
    );
  } finally {
    await client.end();
  }
}

dropAllTables().catch(error => {
  console.error('Failed to reset the database:', error.message);
  process.exitCode = 1;
});
