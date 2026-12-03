const express = require('express');
const { attachBackupRoutes } = require('../Node/localBackupHandler');

module.exports = function setupProxy(app) {
  attachBackupRoutes(app, express);
};
