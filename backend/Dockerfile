FROM alpine:3.20

ARG PB_VERSION=0.31.0

RUN apk add --no-cache unzip ca-certificates wget

# download PocketBase
RUN wget -q https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_amd64.zip -O /tmp/pb.zip \
 && unzip /tmp/pb.zip -d /pb && rm /tmp/pb.zip && chmod +x /pb/pocketbase

COPY pb_migrations /pb/pb_migrations
COPY entrypoint.sh /pb/entrypoint.sh
RUN chmod +x /pb/entrypoint.sh

WORKDIR /pb
EXPOSE 8090

# pb_data lives on a Railway volume mounted at /pb/pb_data
CMD ["/pb/entrypoint.sh"]
