import { useState } from "react";
import useAxiosPrivate from "@/hooks/useAxiosPrivate";

const useField = () => {
  const axiosPrivate = useAxiosPrivate();
  const [fields, setFields] = useState([]);

  const fetchFields = async () => {
    const response = await axiosPrivate.get("/field");
    const fetchedFields = response.data.fields ?? [];
    setFields(fetchedFields);
    return fetchedFields;
  };

  const createField = async (fieldData) => {
    const response = await axiosPrivate.post("/field", fieldData);
    const createdField = response.data.field;
    setFields((prevFields) => [...prevFields, createdField]);
    return createdField;
  };

  const deleteField = async (fieldId) => {
    await axiosPrivate.delete(`/field/${fieldId}`);
    setFields((prevFields) =>
      prevFields.filter((field) => Number(field.id) !== Number(fieldId))
    );
  };

  const updateField = async (fieldId, fieldData) => {
    const response = await axiosPrivate.put(`/field/${fieldId}`, fieldData);
    const updatedField = response.data.field;
    setFields((prevFields) =>
      prevFields.map((field) =>
        Number(field.id) === Number(fieldId) ? updatedField : field
      )
    );
    return updatedField;
  };

  return {
    fields,
    setFields,
    createField,
    deleteField,
    fetchFields,
    updateField,
  };
};

export default useField;
