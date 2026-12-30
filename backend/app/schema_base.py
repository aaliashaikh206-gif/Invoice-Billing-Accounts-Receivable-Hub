from typing import Annotated
from pydantic import BaseModel, ConfigDict, StringConstraints
from pydantic.alias_generators import to_camel


class Input(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True,
                              extra='forbid', str_strip_whitespace=True)


Name = Annotated[str, StringConstraints(min_length=1, max_length=160)]
Id = Annotated[str, StringConstraints(min_length=1, max_length=36)]
