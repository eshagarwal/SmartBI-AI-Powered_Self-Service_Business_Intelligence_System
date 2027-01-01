-- Read-only login for SmartBI. The missing privileges are what protects the data: a session can
-- change default_transaction_read_only and statement_timeout for itself.
\getenv reader_password SMARTBI_READER_PASSWORD
CREATE ROLE smartbi_reader LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
  PASSWORD :'reader_password';
ALTER ROLE smartbi_reader SET default_transaction_read_only = on;
ALTER ROLE smartbi_reader SET statement_timeout = '15s';

-- By default every role may create temporary tables and connect to every database.
REVOKE ALL ON DATABASE :"DBNAME" FROM PUBLIC;
REVOKE CONNECT ON DATABASE postgres, template1 FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- Large objects are the other thing every role may write.
REVOKE EXECUTE ON FUNCTION lo_creat(integer), lo_create(oid), lo_from_bytea(oid, bytea),
  lo_open(oid, integer), lowrite(integer, bytea), lo_put(oid, bigint, bytea) FROM PUBLIC;

GRANT CONNECT ON DATABASE :"DBNAME" TO smartbi_reader;
GRANT USAGE ON SCHEMA public TO smartbi_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO smartbi_reader;
