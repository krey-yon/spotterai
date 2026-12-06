from __future__ import annotations

from datetime import UTC, datetime

from rest_framework import serializers


class LocationInputSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=160, required=False, allow_blank=True)
    label = serializers.CharField(max_length=160, required=False, allow_blank=True)
    lng = serializers.FloatField(required=False, min_value=-180.0, max_value=180.0)
    lat = serializers.FloatField(required=False, min_value=-90.0, max_value=90.0)


class AnalyzeRoutesRequestSerializer(serializers.Serializer):
    origin = serializers.JSONField()
    destination = serializers.JSONField()
    departure_time = serializers.CharField(max_length=64)
    load_weight_lbs = serializers.FloatField(min_value=0.0, max_value=200000.0)
    interval_miles = serializers.ChoiceField(choices=[10, 25, 50], default=25)
    mode = serializers.ChoiceField(choices=["demo", "live"], default="live")

    def _validate_location(self, val: object, field_name: str) -> str | dict:
        if isinstance(val, str):
            if not val.strip():
                raise serializers.ValidationError(f"{field_name} cannot be empty.")
            return val.strip()
        if isinstance(val, dict):
            ser = LocationInputSerializer(data=val)
            ser.is_valid(raise_exception=True)
            data = ser.validated_data
            has_coords = "lng" in data and "lat" in data
            has_name = bool((data.get("name") or data.get("label") or "").strip())
            if not has_coords and not has_name:
                raise serializers.ValidationError(
                    f"{field_name} must include a location name or coordinates."
                )
            return data
        raise serializers.ValidationError(f"{field_name} must be a string or location object.")

    def validate_origin(self, value: object) -> str | dict:
        return self._validate_location(value, "origin")

    def validate_destination(self, value: object) -> str | dict:
        return self._validate_location(value, "destination")

    def validate_departure_time(self, value: str) -> datetime:
        cleaned = value.strip()
        try:
            dt = datetime.fromisoformat(cleaned.replace("Z", "+00:00"))
        except ValueError as exc:
            raise serializers.ValidationError(
                "departure_time must be a valid ISO-8601 datetime."
            ) from exc
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=UTC)
        return dt.astimezone(UTC)
