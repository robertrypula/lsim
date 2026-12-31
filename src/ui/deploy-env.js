/* global __IS_NETLIFY__ */

/**
 * Detects whether lsim is running from a Netlify deployment (works on both
 * *.netlify.app preview URLs and custom domains like lsim.pl built on Netlify CI,
 * while remaining false during local development).
 */
export function isNetlifyDeploy() {
    if (typeof __IS_NETLIFY__ !== 'undefined' && __IS_NETLIFY__) {
        return true;
    }
    if (typeof window !== 'undefined') {
        const host = window.location?.hostname || '';
        if (/(^|\.)netlify\.(app|live)$/i.test(host)) {
            return true;
        }
    }
    return false;
}
