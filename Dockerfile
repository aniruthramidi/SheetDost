# SheetDost web + worker image (same image, different command).
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Prisma engine download needs network at build time.
RUN npx prisma generate && npx next build
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app ./
EXPOSE 3000
# Web:  docker run ... npm start
# Worker: docker run ... npm run worker
CMD ["npm", "start"]
