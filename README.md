# 75TimeTrack Pro

Een moderne tijdregistratie-applicatie voor professionals.

## Implementatie op Vercel

Deze applicatie is voorbereid voor eenvoudige import en hosting op [Vercel](https://vercel.com).

### Stappen voor import:

1.  **Push je code naar GitHub/GitLab/Bitbucket.**
2.  **Importeer het project in Vercel:**
    *   Ga naar het Vercel Dashboard en klik op "Add New" > "Project".
    *   Selecteer je repository.
3.  **Configuratie:**
    *   Vercel zal automatisch herkennen dat dit een Vite/React project is.
    *   **Environment Variables:** Voeg de volgende omgevingsvarianten toe in Vercel (instellingen van het project):
        *   `GEMINI_API_KEY`: Je Google Gemini API Key.
4.  **Hulp:** De applicatie gebruikt Firebase. Zorg ervoor dat `firebase-applet-config.json` aanwezig is in je repository of kopieer de waarden naar omgevingsvariabelen als je die wilt overschrijven in de code.

## Lokale Ontwikkeling

1.  Installeer afhankelijkheden: `npm install`
2.  Start de dev server: `npm run dev`
3.  Bouw voor productie: `npm run build`

## Technologieën

-   **Frontend:** React 19 + Vite
-   **Styling:** Tailwind CSS
-   **Backend:** Firebase (Auth, Firestore)
-   **AI:** Google Gemini API
-   **Animaties:** Motion
