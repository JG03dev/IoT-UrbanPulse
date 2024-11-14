module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'], // Asegúrate de que esta línea esté presente
    // Eliminamos 'expo-router/babel' de los plugins
    plugins: [], // Puedes dejar los plugins vacíos si no hay otros
  };
};