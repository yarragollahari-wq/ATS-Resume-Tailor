# ATS Resume Tailor

## Deploy on Vercel

1. Create a dedicated [OpenRouter key](https://openrouter.ai/settings/keys) and set a spending limit. Anyone with access to the deployed site can use its credits.
2. Put this project in its own Git repository and import it into Vercel. Use the directory containing `vercel.json`, `api` and `public` as the project root. Choose **Other** for the framework and leave build and install commands empty. All browser libraries are included.
3. In **Environment Variables**, add `OPENROUTER_API_KEY` for **Production**. Paste the secret as the value without quotes or a Bearer prefix. Save and deploy. If already deployed, [redeploy after adding or changing the key](https://vercel.com/docs/environment-variables/managing-environment-variables).
4. Test the production URL with a sample resume and job description. Share the production link with friends. Visitors never have to enter your key.

The gear controls the model and local saving. Claude Sonnet 4.6 is the default. Claude Haiku 4.5 is also available. Opening the HTML file directly lets you inspect the layout. Shared generation requires the Vercel function.

## Data and cost

Uploads are read locally. The master resume is saved in the browser by default. On a shared device, turn off “Remember my resume” in Settings and save, then reload to clear the page. Generate sends the resume text and job description through your Vercel function to OpenRouter and the model provider. The app has no database and does not log the documents.

Each generation makes two model requests and may make a third to check missing keywords. The basic limit of five generations per IP per ten minutes applies separately to each running server instance. It can reset and does not cap total spending. Keep the provider limit in place and monitor usage. The app has no sign-in requirement.

## Files

- `public/index.html`, `styles.css` and `app.js` contain the interface and document tools.
- `public/resume.js` shares resume formatting and keyword matching logic with the function.
- `api/tailor.js` holds the model allowlist, prompts and OpenRouter calls.
- `public/vendor` includes PDF.js 5.4.624, Mammoth 1.13.1, docx 9.6.1 and DM Sans (Fontsource 5.3.1) with their licenses.
