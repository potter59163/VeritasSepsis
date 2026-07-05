/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Allow the dashboard pages to read the API base at runtime.
  env: {
    NEXT_PUBLIC_API_BASE: process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000",
  },
  async redirects() {
    // Rebuilt as a 2-page site: "/" is the predictor, "/features" merges the
    // old trust dashboard + cheating-AI demo + start-here tour.
    return [
      { source: "/predict", destination: "/", permanent: false },
      { source: "/trust", destination: "/features", permanent: false },
      { source: "/cheating-ai", destination: "/features", permanent: false },
      { source: "/start", destination: "/features", permanent: false },
    ];
  },
};
export default nextConfig;
