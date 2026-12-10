// Shared controller wrapper: run the handler, send its result as JSON (status from result.status)
// and pass errors to the Express error handler.
exports.handle = fn => async (req, res, next) => {
    try {
        const result = await fn(req, res);
        res.status(result?.status || 200).json(result);
    }
    catch (error) {
        next(error);
    }
};
