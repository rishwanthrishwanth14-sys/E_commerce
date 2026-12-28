import api from "./api";


// reviewsummary
export const getProductReviewSummary = async (productId) =>{
    const response = await api.get(
        `/api/ai/products/${productId}/review-summary`
    );
    return response.data;
}

//ai chat

export const sendAIChatMessage = async (message)=>{
    const response = await api.post("/api/ai/chat",{
        message:message
    })

    return response.data;
}