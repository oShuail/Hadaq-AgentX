package com.example.hadaq.Entity.Converter;

import com.example.hadaq.Model.ApprovalDecision;
import jakarta.persistence.Converter;
import tools.jackson.core.type.TypeReference;

import java.util.List;

// the JSON columns of the approval requests
public final class ApprovalConverters {

    private ApprovalConverters() {
    }

    @Converter
    public static class Decisions extends JsonColumnConverter<List<ApprovalDecision>> {
        public Decisions() {
            super(new TypeReference<>() {
            });
        }
    }
}
