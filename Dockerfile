FROM node:22-alpine
WORKDIR /app
# DATA_DIR is where the SQLite DB and photos live; mount persistent storage there.
# (On Railway the attached volume's path is picked up automatically.)
ENV NODE_ENV=production DATA_DIR=/data PORT=3000
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js db.js contest.js ./
COPY public ./public
EXPOSE 3000
CMD ["node", "server.js"]
