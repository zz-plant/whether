# The image and playwright-core must be the same version, or WebKit is not found.
FROM mcr.microsoft.com/playwright:v1.63.0-noble
WORKDIR /check
RUN npm init -y >/dev/null && npm install --omit=dev --no-audit --no-fund playwright-core@1.63.0
COPY pages.mjs ./
COPY container/check.mjs container/server.mjs ./container/
USER pwuser
EXPOSE 8080
CMD ["node", "container/server.mjs"]
