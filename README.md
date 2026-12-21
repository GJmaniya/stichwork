# stichwork
# stichwork

## AWS Amplify

Select the Next.js framework, repository root and the database backend when creating the app. Deploy the migrations directory with the application. The server connects to the environment's PostgreSQL branch using its Amplify IAM credentials. The shop continues to use its existing single-owner login. Configure the runtime role for database access as described in the [Amplify connection guide](https://docs.aws.amazon.com/amplify/latest/userguide/backend-database-connect.html).

On a new database, initialize the owner once. To keep your existing shop, import the local SQLite database into the empty destination instead. Run from a trusted computer with the project dependencies installed and the target PostgreSQL connection configured in the server-only STITCHWORKS_DATABASE_URL environment variable. Use a current Amplify database token for the intended environment and verified TLS. Keep credentials out of Git and terminal history.

    npm run setup-owner
    # Or, for an existing shop:
    node scripts/import-shop.js /path/to/account.sqlite3

The import copies the owner, shop profile and documents in one transaction. Sessions are created again at sign-in. Local development without a PostgreSQL connection continues to use SQLite.
