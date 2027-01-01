# Sales database image

PostgreSQL 17 with the Olist sales data, converted from `data/olist.sqlite`. The data loads the first time
the container starts on an empty volume, which takes a few seconds. Table and column names match SQLite.

Run all commands from the repository root. The export needs Python 3.10 or later and no packages.

## Build

```bash
git lfs pull                  # only if data/olist.sqlite is not there yet
python3 db/export_data.py     # writes db/build/, which Git ignores
podman manifest rm localhost/smartbi-olist-db:1.0    # only when rebuilding
podman build --platform linux/amd64,linux/arm64 --manifest localhost/smartbi-olist-db:1.0 db
```

Without the `manifest rm`, a rebuild adds to the old images instead of replacing them.

## Run

Set both passwords in your shell first. The image contains none and does not start without them.

```bash
podman run -d --name olist-db -p 127.0.0.1:5432:5432 --shm-size=256m \
  -e POSTGRES_PASSWORD -e SMARTBI_READER_PASSWORD \
  -v olist-db:/var/lib/postgresql/data localhost/smartbi-olist-db:1.0
```

| Setting | Meaning |
|---|---|
| `POSTGRES_PASSWORD` | Password of the administrator, `postgres` |
| `SMARTBI_READER_PASSWORD` | Password of `smartbi_reader`, the role SmartBI should use |

- The database is called `olist`.
- The passwords are set on the first start only. Changing the settings later has no effect on an existing volume.
- If the first start is interrupted, the container refuses to use the volume. Delete the volume and start again.
- On Kubernetes, set `PGDATA` to a subfolder of the mounted volume, for example `/var/lib/postgresql/data/pgdata`.

`smartbi_reader` can only read. Its sessions are read-only and stop a query after 15 seconds. A session can
switch off those two settings, but it still has no permission to change data. The role can also change its
own password, so the application should accept only `SELECT` statements.

## Test

```bash
python3 db/test_image.py
```

This takes about 40 seconds. It compares every value with SQLite, tries to write as `smartbi_reader`, and
restarts on the same volume. It removes its containers and volume at the end.

## Push to Docker Hub

Log in yourself first. This pushes both platforms. Use a new version number when the data or schema changes.

```bash
podman login docker.io
podman manifest push --all localhost/smartbi-olist-db:1.0 docker://docker.io/eshagarwal/smartbi-olist-db:1.0
```

## Data source and licence

- [Brazilian E-Commerce Public Dataset by Olist](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce)
- [Marketing Funnel by Olist](https://www.kaggle.com/datasets/olistbr/marketing-funnel-olist), for `leads_qualified` and `leads_closed`

Kaggle lists both under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/): credit Olist,
do not use the data commercially, and share changed versions under the same licence. This applies to the
image too, because it contains the data. Here the data was only converted to PostgreSQL types.
