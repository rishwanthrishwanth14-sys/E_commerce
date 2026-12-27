
const { searchProducts } = require("../models/productModel");

// Search products using database filters
const runProductSearch = async (args = {}) => {
    try {
        const {
            keyword,
            maxPrice,
            inStock,
            limit
        } = args;

        // Validate keyword
        if (
            keyword !== undefined &&
            typeof keyword !== "string"
        ) {
            throw new Error("Keyword must be a string");
        }

        // Validate price
        if (
            maxPrice !== undefined &&
            (
                typeof maxPrice !== "number" ||
                maxPrice < 0
            )
        ) {
            throw new Error("Invalid maximum price");
        }

        // Validate stock filter
        if (
            inStock !== undefined &&
            typeof inStock !== "boolean"
        ) {
            throw new Error("Invalid stock filter");
        }

        // Search the MySQL database
        const products = await searchProducts({
            keyword: keyword?.trim(),
            maxPrice,
            inStock,
            limit
        });
        console.log("PRODUCTS FROM MYSQL:", products);
        console.log("PRODUCT COUNT:", products.length);

        // Return actual database results
        return {
            success: true,
            count: products.length,
            products
        };

    } catch (error) {
        console.error("AI Product Search Error:", error.message);

        return {
            success: false,
            message: "Unable to search products"
        };
    }
};

module.exports = {
    runProductSearch
};
