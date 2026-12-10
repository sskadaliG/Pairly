// Settings for the login cookie, shared by login, password change and logout
// so they always match (a cookie is only cleared if the settings match).
const isProduction = process.env.NODE_ENV === "production";

const cookieOptions = {
    // Page scripts can't read it, so an XSS bug can't steal the login
    httpOnly: true,
    // Only sent over HTTPS. Off on your computer, because localhost uses plain http.
    secure: isProduction,
    // Not sent on requests started by other websites (forms, scripts, images),
    // which blocks CSRF. Still sent when you follow a link to Pairly.
    sameSite: "lax",
};

module.exports = cookieOptions;
