package com.example.hadaq.Enum;

import com.example.hadaq.Api.ApiException;
import com.fasterxml.jackson.annotation.JsonValue;

// an agent action (contracts/approval_policy.json): done on its own, waiting for people, or decided
public enum ApprovalStatus {
    AUTO_DONE("auto_done"),
    PENDING("pending"),
    APPROVED("approved"),
    REJECTED("rejected");

    private final String value;

    ApprovalStatus(String value) {
        this.value = value;
    }

    // the value on the wire (JSON, MQTT, database)
    @JsonValue
    public String value() {
        return value;
    }

    public static ApprovalStatus fromValue(String value) {
        for (ApprovalStatus item : values()) {
            if (item.value.equalsIgnoreCase(value)) {
                return item;
            }
        }
        throw new ApiException("Unknown ApprovalStatus: " + value);
    }
}
