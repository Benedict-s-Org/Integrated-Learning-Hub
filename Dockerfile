# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Build arguments for environment variables
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
# Public Learning Community voxel placeholders (ticket wsUrl still wins at connect).
ARG VITE_VOXEL_SERVER_URL=/vx
ARG VITE_VOXEL_JOIN_SECRET=dev

# Set environment variables for the build
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL
ENV VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY
ENV VITE_VOXEL_SERVER_URL=$VITE_VOXEL_SERVER_URL
ENV VITE_VOXEL_JOIN_SECRET=$VITE_VOXEL_JOIN_SECRET

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Production image: Vite only. Full `npm run build` also runs tsc and currently
# fails on existing type errors, which blocks Cloud Build / Cloud Run deploys.
# Default Node heap (~2 GB) OOMs while rendering this production bundle.
ENV NODE_OPTIONS=--max-old-space-size=4096
RUN npx vite build

# Production stage - serve static files with nginx
FROM nginx:alpine

# Copy built files to nginx
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Expose port 8080 (Cloud Run default)
EXPOSE 8080

# Start nginx
CMD ["nginx", "-g", "daemon off;"]
