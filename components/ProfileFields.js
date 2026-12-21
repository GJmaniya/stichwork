import { Fragment } from "react";
import { fields } from "../lib/fields";
export default function ProfileFields({profile = {}}) {
  return fields.map(([name,label,maxLength]) => {
    const props = {name,maxLength,required:true,defaultValue:profile[name] || ""};
    return <Fragment key={name}>{name === "bankName" && <h3>Bank details</h3>}
      <label className="field"><span className="field-caption">{label}</span>
        {name === "businessAddress" ? <textarea {...props} rows={2}/> : <input {...props} type={name === "businessMobile" ? "tel" : "text"}/>}
      </label></Fragment>;
  });
}
