const lintStagedConfig = {
  '*.{ts,tsx}': ['eslint --fix', 'prettier --write'],
  '*.{js,mjs,cjs,json,css,yml,yaml}': ['prettier --write'],
};

export default lintStagedConfig;
