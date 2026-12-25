// ALLOW CUSTOMER AND ADMIN TO ACCESS AI CHAT

const allowAIChat = (req, res, next) => {

    const user = req.user;

    // CUSTOMER CHECK
    const isCustomer =
        user &&
        user.role === "customer" &&
        Number.isInteger(Number(user.customerId)) &&
        Number(user.customerId) > 0;


    // ADMIN CHECK
    const isAdmin =
        user &&
        user.role === "user" &&
        user.isUser === true &&
        Number.isInteger(Number(user.userId)) &&
        Number(user.userId) > 0;


    // ALLOW BOTH
    if (isCustomer || isAdmin) {
        return next();
    }


    // DENY OTHER USERS
    return res.status(403).json({
        success: false,
        message: "You are not allowed to access AI Assistant"
    });

};


module.exports = {
    allowAIChat
};