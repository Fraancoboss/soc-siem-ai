from pydantic import BaseModel, HttpUrl


class CreateCheckoutSessionResponse(BaseModel):
    checkout_url: HttpUrl
