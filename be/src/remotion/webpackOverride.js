const path = require("path");
const fs = require("fs");

const resolveFrontendSrc = () => {
  const candidates = [
    path.resolve(__dirname, "../../../../fe/src"),
    path.resolve(__dirname, "../../../fe/src"),
    "/fe/src",
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return candidates[0];
};

// Força uma única cópia de remotion/react: os componentes em fe/src, ao rodar
// fora do Docker, resolveriam a cópia de fe/node_modules (versão diferente),
// e duas instâncias do remotion quebram o contexto (useCurrentFrame etc.).
const resolvePackageDir = (name) => {
  try {
    return path.dirname(
      require.resolve(`${name}/package.json`, {
        paths: [path.resolve(__dirname, "../..")],
      }),
    );
  } catch {
    return null;
  }
};

const SHARED_PACKAGES = ["remotion", "react", "react-dom"];

const webpackOverride = (currentConfiguration) => {
  const feSrc = resolveFrontendSrc();
  const sharedAliases = SHARED_PACKAGES.reduce((acc, name) => {
    const dir = resolvePackageDir(name);
    if (dir) acc[name] = dir;
    return acc;
  }, {});

  return {
    ...currentConfiguration,
    module: {
      ...currentConfiguration.module,
      rules: [
        ...(currentConfiguration.module?.rules || []),
        // fe/package.json é "type": "module": sem isto, imports sem extensão a
        // partir de arquivos .js do frontend falham fora do Docker.
        { test: /\.m?js$/, resolve: { fullySpecified: false } },
      ],
    },
    resolve: {
      ...currentConfiguration.resolve,
      alias: {
        ...(currentConfiguration.resolve?.alias || {}),
        ...sharedAliases,
        "@": feSrc,
      },
      modules: [
        ...(currentConfiguration.resolve?.modules || ["node_modules"]),
        path.resolve(__dirname, "../../node_modules"),
      ],
    },
  };
};

webpackOverride.resolveFrontendSrc = resolveFrontendSrc;

module.exports = webpackOverride;
