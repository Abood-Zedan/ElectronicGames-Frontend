import { contactInformation } from "../src/content/contactInformation.js";

for (const { name, url } of contactInformation.socialLinks) {
  try {
    const response = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(20000),
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    console.log(
      JSON.stringify({
        platform: name,
        requestedUrl: url,
        status: response.status,
        finalUrl: response.url,
      }),
    );
    await response.body?.cancel();
  } catch (error) {
    console.log(
      JSON.stringify({
        platform: name,
        requestedUrl: url,
        error: error.cause?.message || error.message,
      }),
    );
  }
}
