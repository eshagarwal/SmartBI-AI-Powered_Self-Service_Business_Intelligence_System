# PostgreSQL with the Olist sales data. Run export_data.py first: it fills build/.
# Only COPY, ENV and LABEL steps, so an image for another CPU type builds without emulation.
FROM docker.io/library/postgres:17

LABEL org.opencontainers.image.title="smartbi-olist-db" \
      org.opencontainers.image.description="PostgreSQL 17 preloaded with the Olist Brazilian e-commerce and marketing funnel data" \
      org.opencontainers.image.licenses="CC-BY-NC-SA-4.0" \
      org.opencontainers.image.source="https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce" \
      smartbi.dataset.sources="https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce https://www.kaggle.com/datasets/olistbr/marketing-funnel-olist" \
      smartbi.dataset.license="CC BY-NC-SA 4.0 (data); converted from SQLite to PostgreSQL" \
      smartbi.software.license="PostgreSQL License (database server)"

ENV POSTGRES_DB=olist

COPY --chmod=755 olist-entrypoint.sh /usr/local/bin/olist-entrypoint.sh
COPY --chmod=755 init/ /docker-entrypoint-initdb.d/
COPY --chmod=644 build/ /usr/share/olist/

ENTRYPOINT ["olist-entrypoint.sh"]
CMD ["postgres"]
