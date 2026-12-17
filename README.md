# Meus Pagamentos

Frontend em HTML, CSS e JavaScript com persistência em JSON no Android.

## Testar no navegador

```bash
npm install
npm run dev
```

No navegador, os dados são armazenados em `localStorage` para facilitar o desenvolvimento.

## Preparar Android com Capacitor

```bash
npm install
npx cap add android
npm run build
npx cap sync android
npx cap open android
```

O repositório `js/repositories/pagamentoRepository.js` usa:
- `localStorage` durante o desenvolvimento no navegador;
- `@capacitor/filesystem` para gravar `pagamentos.json` no diretório privado do aplicativo Android.

A pasta Android será criada pelo Capacitor. O APK ainda precisa ser compilado após configurar o ambiente Android.
