// SuggestionController (report 3.2.1.2, UC-22): suggested accounts on the home page.
const { handle } = require('./respond');
const suggestionService = require('../services/suggestionService');

exports.getSuggestedUsers = handle(req => suggestionService.suggestedUsers(req.currentUser.id));
