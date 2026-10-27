# llma-fe — LLM Accademy, frontend

È l'interfaccia web di LLM Accademy: una SPA SvelteKit 2 con Svelte 5, Tailwind 4, Paraglide per i testi in 7 lingue e MSW per i mock.

Si compila come sito statico dentro `../llma-be/static`, e lo serve il backend FastAPI. Architettura, API e convenzioni sono descritte nella documentazione tecnica del backend: [../llma-be/docs/documentazione-tecnica.md](../llma-be/docs/documentazione-tecnica.md).

## Comandi

```
npm install
npm run dev      sviluppo con i mock MSW (src/lib/mocks), senza backend
npm run check    controllo di tipi e Svelte: va tenuto a 0 errori
npm run build    compila in ../llma-be/static (poi committare quei file nel backend)
```

In sviluppo i mock partono sempre (`src/hooks.client.ts`). Per provare con il backend vero, compila con `npm run build` e apri l'app servita da `uvicorn` (http://127.0.0.1:8000).

## Struttura

| Percorso | Contenuto |
| --- | --- |
| `src/routes/(app)/` | Pagine: home, nuova pipeline, pagina della pipeline, parametri di fase, strumenti, code di revisione |
| `src/lib/domain/` | Tipi e logica di dominio. In `pipeline.ts` c'è lo schema dei parametri per fase (`PHASE_PARAM_SCHEMA`), da tenere allineato a `DEFAULT_PHASE_CONFIG` del backend |
| `src/lib/components/` | Pannelli e modali riusabili |
| `src/lib/api/client.ts` | `apiFetch`: token, rinnovo, logout |
| `src/lib/mocks/` | Mock MSW per lo sviluppo |
| `messages/*.json` | Testi in it, en, de, es, fr, pt, zh |

## Convenzioni

- **Testi:** ogni testo nuovo va in tutte e 7 le lingue di `messages/*.json`.
- **Parametri di fase:** la descrizione di un parametro è la chiave `param_desc_<fase>_<parametro>`.
- **Commit:** una modifica che tocca anche il backend si committa insieme nei due repository.
